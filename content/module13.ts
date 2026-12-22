import { Lesson } from '../lib/lesson-types';

// Module 13: Linux networking kernel internals.
// Kernel code cannot run in the browser or the sandbox. Every kernel listing is labelled "not runnable
// here" and describes Linux 7.0 (checked against the 7.0.0-43-generic headers on an Ubuntu 24.04 machine).
// The programs are either user-space MODELS of a kernel mechanism (they say so in their first comment)
// or REAL user-space programs that read what the running kernel exposes (/proc, netlink).
// Command output quoted in the text was captured on that machine and is labelled with the tool version.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

export const module13: Lesson[] = [
  /* ------------------------------------------------------------------ 1 */
  L({
    id: 'm13-netsrc', title: 'Networking source structure: where the stack lives', level: 'intermediate',
    summary: 'A map of the Linux networking code: which directories hold sockets, the device core, IPv4, bridging, netfilter, traffic control and drivers. Protocols plug into each other through registered handlers, not direct calls.',
    prerequisites: ['m1-ethertype', 'm3-struct'],
    intro: [
      'The **networking stack** is the part of the Linux kernel that moves packets between network interfaces and the programs that use sockets. When a program calls `send()`, the stack adds TCP, IP and Ethernet headers and hands the result to a **driver**. When a frame arrives, the stack checks it, strips the headers layer by layer and queues the data on the right socket. This module describes **Linux 7.0**, the version whose headers are installed on the machine this course was written on (`uname -r` printed `7.0.0-43-generic`). Kernel code cannot run in this course. Kernel listings are shown as text and marked **not runnable here**; the programs you can run are either **user-space models** of a mechanism or **real programs** that read what the running kernel reports.',
      'The source is laid out like a city, one district per layer. `net/socket.c` implements the socket system calls. `net/ipv4/` holds IPv4 and everything that rides on it: `ip_input.c` and `ip_output.c`, routing (`route.c`, `fib_trie.c`), `arp.c`, `tcp*.c` and `udp.c`. `net/ipv6/` is the IPv6 twin. `net/core/` is protocol-independent: `skbuff.c` (the packet buffer), `dev.c` (the device layer, receive and transmit core), `neighbour.c`, `rtnetlink.c`, `gro.c` and `gso.c`. `net/ethernet/eth.c` knows Ethernet headers. Drivers live under `drivers/net/`: real NICs in `drivers/net/ethernet/<vendor>/`, virtual devices in files such as `veth.c`, `loopback.c` and `virtio_net.c`. Features have their own directories: `net/bridge/` (the software switch), `net/8021q/` (VLAN devices), `net/netfilter/` plus `net/ipv4/netfilter/` (firewalling, NAT, connection tracking), `net/sched/` (traffic control: queueing disciplines `sch_*.c`, classifiers `cls_*.c`, actions `act_*.c`), `net/netlink/` (`af_netlink.c`, `genetlink.c`) and `net/psample/` (packet sampling, used for sFlow).',
      'Each directory has a `Makefile` whose `obj-$(CONFIG_...)` lines read a **Kconfig option** and decide what is built in, built as a **loadable module**, or left out. Headers come in three groups. `include/linux/skbuff.h` and `include/linux/netdevice.h` define the two central structures. `include/net/` holds protocol internals (`sch_generic.h`, `genetlink.h`, `psample.h`). `include/uapi/linux/` holds the **UAPI header** files, the part shared with user space. When you write `#include <linux/netfilter.h>` in a user program you get the uapi copy, so constants such as `NF_DROP` are identical on both sides.',
      'Two structures tie everything together: **struct sk_buff**, one packet, and **struct net_device**, one interface. **The layers do not call each other by name: they register handlers and look them up.** IPv4 calls `dev_add_pack()` with a **struct packet_type** that says "give me EtherType 0x0800, my function is `ip_rcv`". The device core looks the EtherType up in a table and calls whatever is registered. Each piece of this code runs in an **execution context** (hard interrupt, softirq or process) that decides what it may do. The program below prints the handler table from the running kernel (`/proc/net/ptype`), and the lab walks one packet through the files it touches.',
    ],
    terms: [
      { term: 'Networking stack', meaning: 'The kernel code between network devices and sockets: device core, protocols, routing, filtering, queueing.' },
      { term: '`net/core/`', meaning: 'Protocol-independent networking code: sk_buff management, the device layer, neighbours, rtnetlink, GRO/GSO.' },
      { term: 'Driver', meaning: 'Code that operates one kind of device. Network drivers live in `drivers/net/` and plug into the core through `net_device_ops`.' },
      { term: 'struct packet_type', meaning: 'A registration record: an EtherType plus the function that receives packets of that type (`ip_rcv` for 0x0800).' },
      { term: '`dev_add_pack()`', meaning: 'Registers a packet_type with the device core. `dev_remove_pack()` removes it.' },
      { term: 'UAPI header', meaning: 'A header under `include/uapi/` that defines the kernel/user-space interface. User programs include it as `<linux/...>`.' },
      { term: 'Kconfig option', meaning: 'A build switch such as `CONFIG_BRIDGE`: y = built in, m = loadable module, n = not built.' },
      { term: 'Loadable module', meaning: 'Kernel code in a `.ko` file, loaded when first needed (`modprobe bridge`).' },
      { term: 'Execution context', meaning: 'Where kernel code runs: hard interrupt, softirq, or process context (a system call or kernel thread). It decides what the code may do, for example whether it may sleep.' },
    ],
    lab: { id: 'm13-rxpath', props: { kind: 'tcp' }, caption: 'Use the receive path as a map of the source tree: step through it and read the **source** box at each stage. Notice how often `net/core/dev.c` appears, and switch the packet to ARP or "forward" to see other files take over after the device core.' },
    program: { realOnly: true, note: 'A REAL program: it reads /proc/net/ptype from the kernel it runs on (the sandbox shares the host kernel, so the list depends on that machine). On the course machine it listed ip_rcv (0800), llc_rcv [llc] (0004), mrp_rcv [mrp] (88f5), arp_rcv (0806), mctp_pkttype_receive (00fa) and ipv6_rcv (86dd). Step through the parsing loop and watch which column becomes the handler.', code: `// REAL program (not a model): list the protocol handlers registered with the
// network core (/proc/net/ptype) and say which source file defines each one.
// Every packet that netif_receive_skb() accepts is handed to the handler whose
// EtherType matches; the handlers are registered with dev_add_pack().
#include <stdio.h>
#include <string.h>

struct where { const char *fn, *file; };
static const struct where map[] = {          // from the Linux 7.0 source tree
    { "ip_rcv",     "net/ipv4/ip_input.c" },
    { "ipv6_rcv",   "net/ipv6/ip6_input.c" },
    { "arp_rcv",    "net/ipv4/arp.c" },
    { "llc_rcv",    "net/llc/llc_input.c" },
    { "mrp_rcv",    "net/802/mrp.c" },
    { "packet_rcv", "net/packet/af_packet.c" },
    { "tpacket_rcv", "net/packet/af_packet.c" },
};

int main(void) {
    FILE *f = fopen("/proc/net/ptype", "r");
    if (!f) { perror("/proc/net/ptype"); return 0; }
    char line[256];
    if (!fgets(line, sizeof line, f)) { fclose(f); return 0; }   // header line
    printf("%-6s %-22s %s\\n", "type", "handler", "defined in");
    while (fgets(line, sizeof line, f)) {
        char type[16], a[64] = "", b[64] = "";
        // lines are "TYPE [DEVICE] FUNCTION [module]"; DEVICE is usually blank
        int n = sscanf(line, "%15s %63s %63s", type, a, b);
        const char *fn = a, *mod = "";
        if (n == 3 && b[0] == '[') mod = b;          // FUNCTION [module]
        else if (n == 3) fn = b;                     // DEVICE FUNCTION
        const char *file = "(not in this program's table)";
        for (unsigned i = 0; i < sizeof map / sizeof map[0]; i++)
            if (strcmp(fn, map[i].fn) == 0) file = map[i].file;
        printf("%-6s %-22s %s %s\\n", type, fn, file, mod);
    }
    fclose(f);
    return 0;
}
` },
    internals: [
      '**Build.** The `Makefile`s are the most reliable index of the tree. `net/core/Makefile` in 7.0 starts with `obj-y := sock.o skbuff.o datagram.o stream.o scm.o ...` and `obj-y += dev.o dev_api.o dev_addr_lists.o dst.o netevent.o neighbour.o rtnetlink.o ... gro.o ... gso.o`; `obj-y` means always built in. `net/bridge/Makefile` has `obj-$(CONFIG_BRIDGE) += bridge.o`, so it depends on the config. In this machine\'s `/boot/config-7.0.0-43-generic`, `CONFIG_BRIDGE=m`, `CONFIG_VLAN_8021Q=m`, `CONFIG_PSAMPLE=m` and `CONFIG_NET_SCH_FQ_CODEL=m`. Those features are modules, loaded on first use, while `net/core` and `net/ipv4` are always in the kernel image.',
      '**Register.** At boot, `inet_init()` in `net/ipv4/af_inet.c` registers TCP, UDP and ICMP as `struct net_protocol` handlers keyed by IP protocol number (6, 17, 1) and calls `dev_add_pack(&ip_packet_type)`. The device core keeps packet_type records in `ptype_base[]`, a 16-bucket hash keyed by EtherType (`PTYPE_HASH_SIZE` is 16 in `netdevice.h`), plus `ptype_all` for taps that want every packet (tcpdump\'s AF_PACKET sockets). `/proc/net/ptype` prints them: the 4-hex-digit type, the device name padded to 8 characters (blank when the handler is for all devices), and the function name, followed by `[module]` if the function lives in a module.',
      '**Pass state.** Layers share information inside the sk_buff, not through arguments. The driver sets `skb->dev` and `skb->protocol`. The IP layer records where its header starts (`skb->network_header`) and where TCP\'s starts (`skb->transport_header`). Routing attaches a destination (`skb->_skb_refdst`). Each layer reads what the layer before it wrote, which is why the next two lessons look at struct sk_buff in detail.',
      '**Pick the context.** Most receive-side code runs in **softirq** context, started by the driver\'s interrupt. System calls run in **process** context. The driver\'s interrupt handler runs in **hard IRQ** context and does as little as possible. The lab colours every stage by context. Code in softirq or hard IRQ context must not sleep, which is why it allocates with `GFP_ATOMIC` and uses spinlocks rather than mutexes.',
      '**Measure.** The running kernel describes its own structures through BTF type information in `/sys/kernel/btf/vmlinux`. `bpftool btf dump file /sys/kernel/btf/vmlinux format raw` (bpftool v7.7.0) on the course machine reported `STRUCT \'sk_buff\' size=232`, `STRUCT \'net_device\' size=2752` and `STRUCT \'net_device_ops\' size=744` (93 function pointers). These sizes depend on the kernel version and configuration.',
      '**Navigate.** `git grep -n "dev_add_pack("` in a kernel tree lists every protocol that registers a packet_type. The cross-reference at elixir.bootlin.com does the same online for any version. `MAINTAINERS` names the subsystem owners. `Documentation/networking/` holds design documents such as `napi.rst`, `scaling.rst` (RSS, RPS, XPS) and `segmentation-offloads.rst`.',
    ],
    experiments: [
      'In the program, add `{ "mctp_pkttype_receive", "net/mctp/route.c" }` to the table, run it, and check that the last unmatched line now gets a file. (The file name is from the 7.0 tree; verify it on elixir.bootlin.com if you can.)',
      'Change the program to read `/proc/net/protocols` instead and print the first column. These are socket-level protocols (TCP, UDP, UNIX, PACKET…), a different registration table.',
      'In the lab, step the TCP packet and count how many stages are in `net/core/dev.c` and how many in `net/ipv4/`. Then choose "IPv4 packet to forward" and note which stages disappear and which file takes over.',
      'If you have a Linux machine, run `ls /sys/kernel/btf/` and `modinfo bridge | head -3` to see which networking features your kernel builds as modules.',
    ],
    debug: {
      brief: 'This parser of /proc/net/ptype works for ip_rcv but claims the LLC handler is called "[llc]" on device "llc_rcv". The four input lines were captured from the course machine and are embedded so the result is repeatable.',
      code: `// Parse lines of /proc/net/ptype. The four lines below were captured on an
// Ubuntu 24.04 machine running Linux 7.0 (embedded so the result is repeatable).
#include <stdio.h>

static const char *captured[] = {
    "0800          ip_rcv\\n",
    "0004          llc_rcv [llc]\\n",
    "0806          arp_rcv\\n",
    "86dd          ipv6_rcv\\n",
};

int main(void) {
    for (unsigned i = 0; i < sizeof captured / sizeof captured[0]; i++) {
        char type[16], dev[64] = "", fn[64] = "";
        // the header says "Type Device Function", so read three columns
        int n = sscanf(captured[i], "%15s %63s %63s", type, dev, fn);
        if (n == 2) { printf("%s -> %s\\n", type, dev); continue; }   // no device column
        printf("%s -> %s (device %s)\\n", type, fn, dev);
    }
    return 0;
}
`, realOnly: true,
      hint: 'Look at the header "Type Device Function". Which column is empty in every line, and what does sscanf do with runs of spaces?',
      rootCause: 'The Device column is blank for handlers that accept packets from every device, and `%s` skips any amount of white space, so it cannot see an empty column. For `0004 llc_rcv [llc]` the three tokens are the type, the function and the module tag; the code assumed type, device, function.',
      fix: 'Recognise the module tag: if the third token starts with `[`, the second token is the function. (Parsing by fixed column positions also works, because the kernel pads the device name to 8 characters.)',
    },
    quiz: [
      { q: 'You want to read the implementation of the fq_codel queueing discipline. Which file?', options: ['net/core/fq_codel.c', 'net/sched/sch_fq_codel.c', 'drivers/net/fq_codel.c', 'net/ipv4/tcp_fq.c'], answer: 1, explain: 'Traffic control lives in `net/sched/`; queueing disciplines are the `sch_*.c` files.' },
      { q: 'A frame arrives with EtherType 0x0806. How does the device core find the function that handles it?', options: ['It calls arp_rcv() directly by name', 'It looks 0x0806 up among the registered packet_type records and calls the function stored there', 'The driver calls arp_rcv()', 'The IP layer forwards it to ARP'], answer: 1, explain: 'ARP registered a packet_type for 0x0806 with `dev_add_pack()`. The core finds it in `ptype_base[]` and calls its `func`, which is `arp_rcv`.' },
      { q: 'A user program includes `<linux/netfilter.h>` and uses NF_ACCEPT. Where does that definition come from?', options: ['include/linux/netfilter.h in the kernel', 'include/uapi/linux/netfilter.h, the user-space API copy', 'glibc', 'It is generated at run time'], answer: 1, explain: 'User space gets the UAPI headers (installed as /usr/include/linux/). The kernel-internal include/linux/netfilter.h includes the uapi one, so the constants match.' },
      { q: 'On the course machine `CONFIG_BRIDGE=m`. What does that mean the first time someone runs `ip link add br0 type bridge`?', options: ['The command fails: the bridge is not built', 'The bridge module is loaded on demand, then the device is created', 'The kernel must be rebuilt', 'Nothing: bridges are always built in'], answer: 1, explain: '`m` means built as a loadable module. The kernel requests the module (via modprobe) when the bridge link type is first asked for.' },
    ],
    practical: { task: 'Which directory of the kernel source holds the queueing disciplines such as sch_tbf.c and sch_fq_codel.c? (path from the top of the tree)', accept: ['net/sched', 'net/sched/', '/net/sched', 'linux/net/sched'], hint: 'Traffic control is "sched" for scheduling.', explain: '`net/sched/` holds traffic control: qdiscs (sch_*), classifiers (cls_*) and actions (act_*).' },
    revisitedIn: ['m13-skb', 'm13-napi'],
  }),

  /* ------------------------------------------------------------------ 2 */
  L({
    id: 'm13-skb', title: 'struct sk_buff: head, data, tail, end, headroom and tailroom',
    summary: 'How the kernel represents one packet: a metadata struct plus a data buffer. Four positions (head, data, tail, end) cut the buffer into headroom, packet data and tailroom.',
    prerequisites: ['m13-netsrc', 'm3-struct'],
    intro: [
      'Every packet inside the Linux kernel is described by a **struct sk_buff** ("socket buffer", usually called an **skb**). It has two parts. The sk_buff struct itself holds metadata: which device the packet came from, its protocol, its length, where each header starts, timestamps, checksum state and much more (232 bytes on the course machine\'s 7.0 kernel). The **data buffer** is a separate block of memory that holds the packet bytes, and the struct points into it. The memory the two parts really use is the skb\'s **truesize**, charged to the socket that owns it.',
      'Four positions describe the buffer. **head** is the start of the allocated buffer and never moves. **end** is the end of the usable area; a **skb_shared_info** struct (page fragments, GSO information, a reference count) is stored right there. **data** is where the packet starts **as the current layer sees it**, and **tail** is one past its last byte. So the buffer is cut into three zones: **headroom** from head to data, the packet data from data to tail (its size is **len**), and **tailroom** from tail to end.',
      'Why leave empty room? Packets grow and shrink at both ends as they move through the layers. On transmit, TCP builds its segment, then IP and then Ethernet each **prepend** a header. Without free space in front, every layer would have to allocate a bigger buffer and copy the whole packet. With headroom reserved in advance, **adding a header just moves the data position back a few bytes**. On receive the opposite happens: each layer strips its header by moving `data` forward. The bytes themselves never move.',
      'The helpers are tiny. `skb_headroom(skb)` returns `data - head`; `skb_tailroom(skb)` returns `end - tail`. `skb_reserve(skb, n)` moves both data and tail forward by n on an **empty** buffer, to create headroom before anything is written. A sender typically calls `alloc_skb(size + room)` and immediately `skb_reserve(skb, room)`. Drivers use `netdev_alloc_skb()`, which reserves `NET_SKB_PAD` bytes for them (`max(32, L1_CACHE_BYTES)`, so 64 on x86-64). One detail surprises people: on 64-bit kernels `tail` and `end` are not pointers. `skbuff.h` says `typedef unsigned int sk_buff_data_t;` when `NET_SKBUFF_DATA_USES_OFFSET` is set (all 64-bit builds), so they are **offsets from head**, which saves 8 bytes per skb. `head` and `data` are real pointers. Always use the helpers (`skb_tail_pointer()`, `skb_end_pointer()`) instead of touching the fields. The program models exactly this layout.',
    ],
    terms: [
      { term: 'struct sk_buff (skb)', meaning: 'The kernel\'s descriptor of one packet: metadata plus pointers into a data buffer.' },
      { term: 'head', meaning: 'Start of the allocated data buffer. Never moves while the buffer exists.' },
      { term: 'data', meaning: 'First byte of the packet as the current layer sees it. Moves back when a header is added, forward when one is removed.' },
      { term: 'tail', meaning: 'One past the last byte of packet data (an offset from head on 64-bit kernels).' },
      { term: 'end', meaning: 'One past the last usable byte of the buffer. `struct skb_shared_info` is stored right there.' },
      { term: 'len', meaning: 'Number of packet bytes. For a linear skb, tail - data.' },
      { term: 'Headroom', meaning: 'Free space between head and data, used to prepend headers without copying.' },
      { term: 'Tailroom', meaning: 'Free space between tail and end, used to append data.' },
      { term: '`skb_reserve()`', meaning: 'Moves data and tail forward together on an empty skb, creating headroom.' },
      { term: 'skb_shared_info', meaning: 'A struct at the end of the buffer holding page fragments, GSO information and a reference count. Shared by clones.' },
      { term: 'truesize', meaning: 'The memory an skb really uses (struct + buffer). Charged to the socket that owns it.' },
    ],
    lab: { id: 'm13-skb', props: { scenario: 'tx', scenarios: ['tx', 'rx'] }, caption: 'Step the transmit scenario and keep your eyes on the **markers** above the bytes and on the headroom/tailroom values. Then try your own: after the last step choose skb_reserve 4 and press Apply. The lab applies it (the kernel would too: skb_reserve does not check), and the note explains why the packet is now wrong.' },
    program: { realOnly: true, note: 'A user-space MODEL of the buffer half of struct sk_buff, with tail and end stored as offsets exactly as on 64-bit kernels. Step through alloc_skb, skb_reserve and the write at the tail; in the Memory view, compare head and data, and check that headroom + len + tailroom is always the buffer size.', code: `// A user-space MODEL of the buffer part of struct sk_buff. Not kernel code.
// Names and helper bodies follow Linux 7.0 (include/linux/skbuff.h). On 64-bit
// kernels tail and end are offsets from head (sk_buff_data_t is unsigned int);
// head and data are real pointers. The real struct has about 60 more fields.
#include <stdio.h>
#include <stdlib.h>

typedef unsigned int sk_buff_data_t;

struct sk_buff {
    unsigned int   len;    // bytes of packet data
    sk_buff_data_t tail;   // offset from head: one past the last data byte
    sk_buff_data_t end;    // offset from head: one past the last usable byte
    unsigned char *head;   // start of the allocated buffer (never moves)
    unsigned char *data;   // first byte of the packet as the current layer sees it
};

struct sk_buff *alloc_skb(unsigned int size) {
    struct sk_buff *skb = malloc(sizeof *skb);
    if (!skb) return NULL;
    skb->head = malloc(size);
    if (!skb->head) { free(skb); return NULL; }
    skb->data = skb->head;   // empty: no headroom, no data,
    skb->tail = 0;
    skb->end  = size;        // everything is tailroom
    skb->len  = 0;
    return skb;
}

void kfree_skb(struct sk_buff *skb) { free(skb->head); free(skb); }

// the same bodies as the kernel's 64-bit inline helpers
unsigned char *skb_tail_pointer(const struct sk_buff *skb) { return skb->head + skb->tail; }
unsigned int skb_headroom(const struct sk_buff *skb) { return (unsigned int)(skb->data - skb->head); }
unsigned int skb_tailroom(const struct sk_buff *skb) { return skb->end - skb->tail; }
void skb_reserve(struct sk_buff *skb, int len) { skb->data += len; skb->tail += len; }

void show(const char *what, const struct sk_buff *skb) {
    printf("%-22s data=%3td tail=%3u end=%3u len=%2u headroom=%3u tailroom=%3u\\n",
           what, skb->data - skb->head, skb->tail, skb->end,
           skb->len, skb_headroom(skb), skb_tailroom(skb));
}

int main(void) {
    // every position is printed relative to head, so the output is the same on every run
    struct sk_buff *skb = alloc_skb(128);
    if (!skb) return 1;
    show("after alloc_skb(128)", skb);

    // A sender that will add Ethernet (14) + IPv4 (20) + UDP (8) = 42 bytes of
    // headers later reserves room for them in front while the buffer is empty.
    skb_reserve(skb, 64);
    show("after skb_reserve(64)", skb);

    // write the payload at the tail; tail and len grow (this is what skb_put does)
    const char msg[] = "hello";
    unsigned char *p = skb_tail_pointer(skb);
    for (unsigned int i = 0; i < sizeof msg - 1; i++) p[i] = (unsigned char)msg[i];
    skb->tail += sizeof msg - 1;
    skb->len  += sizeof msg - 1;
    show("after writing 5 bytes", skb);

    printf("headroom + len + tailroom = %u (the buffer size)\\n",
           skb_headroom(skb) + skb->len + skb_tailroom(skb));
    printf("payload: %.5s\\n", (const char *)skb->data);
    kfree_skb(skb);
    return 0;
}
` },
    internals: [
      '**Layout.** A cut-down view of the real struct (Linux 7.0, `include/linux/skbuff.h`, not runnable here; "…" marks omitted fields):\n```\nstruct sk_buff {\n\tunion {\n\t\tstruct {\n\t\t\tstruct sk_buff\t\t*next;\n\t\t\tstruct sk_buff\t\t*prev;\n\t\t\tunion {\n\t\t\t\tstruct net_device\t*dev;\n\t\t\t\t…\n\t\t\t};\n\t\t};\n\t\t…\n\t};\n\tstruct sock\t\t*sk;\n\t…\n\tchar\t\t\tcb[48] __aligned(8);\n\t…\n\tunsigned int\t\tlen,\n\t\t\t\tdata_len;\n\t__u16\t\t\tmac_len,\n\t\t\t\thdr_len;\n\t…\n\t__be16\t\t\tprotocol;\n\t__u16\t\t\ttransport_header;\n\t__u16\t\t\tnetwork_header;\n\t__u16\t\t\tmac_header;\n\t…\n\tsk_buff_data_t\t\ttail;\n\tsk_buff_data_t\t\tend;\n\tunsigned char\t\t*head,\n\t\t\t\t*data;\n\tunsigned int\t\ttruesize;\n\trefcount_t\t\tusers;\n\t…\n};\n```\nBTF on the course machine places `len` at byte 112, `tail` at 188, `end` at 192, `head` at 200 and `data` at 208 of the 232-byte struct; the layout is chosen so the fields used together share cache lines.',
      '**Allocate.** `alloc_skb(size, gfp)` makes two allocations: the sk_buff from its own slab cache (`skbuff_head_cache`, visible in `/sys/kernel/slab/`), and the data buffer from kmalloc or a page fragment. The buffer is bigger than `size`. `struct skb_shared_info` (320 bytes on the course machine, per BTF) is placed at `head + end`, and the size is rounded up to what the allocator really returns, so `end` can be larger than you asked for. After allocation `head == data` and `tail == 0`: no headroom, everything is tailroom.',
      '**Find headers.** Header positions are offsets too. `mac_header`, `network_header` and `transport_header` are 16-bit offsets from head, set with `skb_reset_network_header(skb)` and read with `skb_network_header(skb)` or `ip_hdr(skb)`. They let a layer find a header even after `data` has moved past it. That is how TCP can still read the IP addresses after the IP layer pulled its header off.',
      '**Scratch space.** The `cb[48]` "control buffer" is private scratch space for whichever layer currently owns the skb. TCP stores its per-segment state (`struct tcp_skb_cb`) there, IP its options. Anything stored in cb is invalid as soon as the skb passes to another layer.',
      '**Clone.** `skb_clone()` makes a second sk_buff that points to the **same** data buffer (the `dataref` count in skb_shared_info goes up). TCP keeps the original for retransmission and sends the clone down the stack. A clone must not write into the shared bytes. Code that needs to modify headers calls `skb_cow_head()` or `skb_unshare()`, which copies when the buffer is shared.',
      '**Grow the headroom.** Headroom is a promise between layers, not a guarantee. If a lower layer needs more than was reserved (a tunnel adding an outer header, a VLAN tag), it calls `skb_cow_head(skb, needed)` or `skb_realloc_headroom()`, which allocate a new, bigger head and copy. Reserving enough up front (`LL_RESERVED_SPACE(dev)`, `MAX_TCP_HEADER`) avoids that copy on the fast path.',
    ],
    experiments: [
      'In the program, change `skb_reserve(skb, 64)` to `skb_reserve(skb, 16)`. Predict the headroom and tailroom after the write before running.',
      'Add a second write of 10 bytes at the tail (copy the loop). Check that tail moves to 79 and tailroom drops to 49, while data stays at 64.',
      'Swap the order: write the payload first, then call skb_reserve(skb, 64). Predict what `payload:` prints, then compare with the debug challenge.',
      'In the lab, switch to the receive scenario. Count the bytes of headroom at the end, and notice that the header bytes are still drawn (faded) in the headroom: pulling does not erase them.',
    ],
    debug: {
      brief: 'A sender writes its payload, then reserves headroom for the headers it will add later. The payload printed afterwards is empty. Step it and watch data and tail.',
      code: `// MODEL of an sk_buff (see the lesson program): reserving headroom too late.
#include <stdio.h>
#include <string.h>

struct sk_buff { unsigned int len, tail, end; unsigned char *head, *data; };

unsigned char *skb_put(struct sk_buff *skb, unsigned int n) {
    unsigned char *p = skb->head + skb->tail;
    skb->tail += n; skb->len += n;
    return p;
}
void skb_reserve(struct sk_buff *skb, unsigned int n) { skb->data += n; skb->tail += n; }

int main(void) {
    unsigned char buf[128] = {0};
    struct sk_buff s = { 0, 0, sizeof buf, buf, buf }, *skb = &s;

    memcpy(skb_put(skb, 5), "hello", 5);       // payload first...
    skb_reserve(skb, 64);                      // ...then "make room for the headers"
    printf("len %u, headroom %td, tailroom %u\\n", skb->len, skb->data - skb->head, skb->end - skb->tail);
    printf("payload at data: \\"%.5s\\"\\n", (const char *)skb->data);
    return 0;
}
`, realOnly: true,
      hint: 'What does skb_reserve move, and where do the five payload bytes sit afterwards?',
      rootCause: '`skb_reserve()` moves **both** data and tail forward. The kernel documents that it is "only allowed for an empty buffer" but does not check. The payload stays at offsets 0..4 while data now points at offset 64, so the packet is 5 bytes of whatever was at 64..68 (zeros here) and the real payload is lost in the headroom.',
      fix: 'Reserve first, while len is 0, then add data with skb_put: `skb_reserve(skb, 64); memcpy(skb_put(skb, 5), "hello", 5);`.',
    },
    quiz: [
      { q: 'An skb has head at offset 0, data at 64, tail at 120 and end at 192. What are headroom, len and tailroom?', options: ['64, 56, 72', '64, 120, 72', '56, 64, 72', '64, 56, 192'], answer: 0, explain: 'headroom = data - head = 64; len = tail - data = 56; tailroom = end - tail = 72. They add up to 192.' },
      { q: 'On x86-64 Linux, what is the type of skb->tail?', options: ['unsigned char *', 'unsigned int, an offset from head', 'size_t', 'struct page *'], answer: 1, explain: '`sk_buff_data_t` is `unsigned int` when NET_SKBUFF_DATA_USES_OFFSET is defined (every 64-bit build). Use skb_tail_pointer() to get an address.' },
      { q: 'Why do senders reserve headroom right after allocating an skb?', options: ['To align the payload for the CPU', 'So lower layers can prepend headers by moving data back instead of copying the packet', 'Because the NIC needs zeros in front', 'To store skb_shared_info'], answer: 1, explain: 'Each layer below adds a header in front. With headroom already there, skb_push only moves a pointer.' },
      { q: 'IP has pulled its header and passed the skb to TCP. How can TCP still read the source IP address?', options: ['It cannot', 'Through skb->network_header, which still records where the IP header starts', 'By calling skb_push(skb, 20) and reading data', 'From skb->cb'], answer: 1, explain: 'The header offsets survive pulls. `ip_hdr(skb)` returns head + network_header; the bytes are still there in the headroom.' },
    ],
    practical: { task: 'An empty skb of size 256 gets skb_reserve(skb, 80) and then skb_put(skb, 100). How many bytes of tailroom are left?', accept: ['76', '76 bytes'], hint: 'tail starts at 80 after the reserve. Where is it after the put?', explain: 'After reserve, data = tail = 80. After put, tail = 180. Tailroom = 256 - 180 = 76 (ignoring the allocator\'s rounding, which can only add room).' },
    revisitedIn: ['m13-skbops', 'm13-nonlinear'],
  }),

  /* ------------------------------------------------------------------ 3 */
  L({
    id: 'm13-skbops', title: 'skb_push, skb_pull and skb_put: adding and stripping headers',
    summary: 'Three operations grow or shrink a packet in place: put appends at the tail, push prepends a header into the headroom, pull strips a header off the front. This lesson also shows what happens when the room runs out.',
    prerequisites: ['m13-skb'],
    intro: [
      'The previous lesson showed the four positions of an skb. Three helpers change them, and almost every networking function uses at least one. `skb_put(skb, n)` **grows the packet at the end**: it returns the old tail (where you write the n new bytes), then moves tail and len forward by n. `skb_push(skb, n)` **grows the packet at the front**: it moves data back by n, adds n to len, and returns the new data, where you write a header. `skb_pull(skb, n)` **shrinks the packet at the front**: it moves data forward by n, subtracts n from len, and returns the new data.',
      'Transmit builds a packet **from the inside out**, like nesting envelopes. UDP reserves headroom, `skb_put`s the payload, then `skb_push`es its 8-byte header; IP pushes 20 bytes; the neighbour layer pushes the 14-byte Ethernet header. Each layer writes only its own header and never touches the payload, which was copied once, from user space, and never again. Receive works **from the outside in**. The driver put the whole frame in the buffer. `eth_type_trans()` reads the EtherType and pulls 14 bytes, so data points at the IP header. IP checks its header and pulls it (`__skb_pull` in `ip_local_deliver_finish`), so data points at TCP or UDP, and so on. **A pull does not erase anything**: the header bytes stay in what has become headroom, and `skb->network_header` still finds them.',
      'Each helper has a checked and an unchecked form. The checked ones, in `net/core/skbuff.c`, catch mistakes. If a put would move tail past end, `skb_put` calls skb_over_panic(). If a push would move data before head, `skb_push` calls skb_under_panic(). Both print the skb and call BUG(), which kills the current kernel thread with an oops (and panics the machine if it is configured to panic on oops). `skb_pull` with n larger than len simply returns NULL. The double-underscore versions (`__skb_put`, `__skb_push`, `__skb_pull`) skip the checks and are used where the caller already knows there is room.',
      'Two companions are worth knowing now. `skb_trim(skb, len)` cuts the packet down to len bytes at the tail, used to drop Ethernet padding or a trailing FCS. `pskb_may_pull(skb, n)` makes sure the first n bytes are in the linear area before you read them through skb->data. You will need it in the next lesson, when part of the packet lives outside the main buffer.',
    ],
    terms: [
      { term: '`skb_put(skb, n)`', meaning: 'Append n bytes: returns the old tail, then tail += n, len += n.' },
      { term: '`skb_push(skb, n)`', meaning: 'Prepend n bytes: data -= n, len += n, returns the new data.' },
      { term: '`skb_pull(skb, n)`', meaning: 'Strip n bytes from the front: data += n, len -= n, returns the new data (NULL if n > len).' },
      { term: 'skb_over_panic / skb_under_panic', meaning: 'The kernel\'s reaction to a put past end / a push before head: it dumps the skb and calls BUG().' },
      { term: 'BUG()', meaning: 'A kernel assertion failure: an oops that kills the current thread and can panic the machine.' },
      { term: '`__skb_push` etc.', meaning: 'Unchecked inline variants, for callers that already know the room exists.' },
      { term: '`eth_type_trans()`', meaning: 'Driver helper: sets skb->protocol and skb->pkt_type from the Ethernet header, then pulls those 14 bytes.' },
      { term: '`skb_trim()`', meaning: 'Shortens the packet to a given length by moving tail back.' },
    ],
    lab: { id: 'm13-skb', props: { scenario: 'tx' }, caption: 'This is the key picture of the module. Step **Transmit** and watch data walk backwards as UDP, IPv4 and Ethernet headers are pushed while tail stays put. Step **Receive** and watch data walk forward as headers are pulled, leaving them behind in the headroom. Run **VLAN** to see a 4-byte tag squeezed in, and **Bug** to see skb_under_panic. Then add your own push, pull or put below the strip.' },
    program: { realOnly: true, note: 'A user-space MODEL of skb_reserve, skb_put, skb_push and skb_pull with the kernel\'s checks. It builds a UDP packet the way the transmit path does, then strips it the way the receive path does. In the step view, watch data move while the bytes stay where they were written. The panic branch calls abort(), as BUG() would stop a kernel thread.', code: `// A user-space MODEL of skb_put, skb_push, skb_pull and skb_reserve. Not kernel code.
// The pointer arithmetic and the panic checks follow Linux 7.0
// (include/linux/skbuff.h, net/core/skbuff.c); the real skb_*_panic() calls BUG().
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct sk_buff {
    unsigned int len;
    unsigned int tail, end;          // offsets from head, as on 64-bit kernels
    unsigned char *head, *data;
};

static void panic(const char *which, const struct sk_buff *skb, unsigned int n) {
    printf("%s: len %u, data %td, tail %u, end %u\\n", which, n,
           skb->data - skb->head, skb->tail, skb->end);
    fflush(stdout);
    abort();                         // the kernel would BUG() here
}

// add n bytes at the end of the data: returns where to write them
unsigned char *skb_put(struct sk_buff *skb, unsigned int n) {
    unsigned char *old_tail = skb->head + skb->tail;
    skb->tail += n;
    skb->len  += n;
    if (skb->tail > skb->end) panic("skb_over_panic", skb, n);
    return old_tail;
}

// add n bytes in front of the data (a header): returns the new start
unsigned char *skb_push(struct sk_buff *skb, unsigned int n) {
    // the kernel subtracts first and then checks data < head; the model checks
    // first, because moving a C pointer before the start of its array is undefined
    if (n > (unsigned int)(skb->data - skb->head)) panic("skb_under_panic", skb, n);
    skb->data -= n;
    skb->len  += n;
    return skb->data;
}

// remove n bytes from the front (strip a header): returns the new start, or NULL
unsigned char *skb_pull(struct sk_buff *skb, unsigned int n) {
    if (n > skb->len) return NULL;   // the kernel refuses, it does not panic
    skb->len  -= n;
    skb->data += n;
    return skb->data;
}

void skb_reserve(struct sk_buff *skb, unsigned int n) { skb->data += n; skb->tail += n; }

void show(const char *what, const struct sk_buff *skb) {
    printf("%-20s data=%2td tail=%2u len=%2u headroom=%2td tailroom=%2u  first byte 0x%02x\\n",
           what, skb->data - skb->head, skb->tail, skb->len,
           skb->data - skb->head, skb->end - skb->tail, skb->len ? skb->data[0] : 0);
}

int main(void) {
    unsigned char buf[96] = {0};
    struct sk_buff s = { .len = 0, .tail = 0, .end = sizeof buf, .head = buf, .data = buf };
    struct sk_buff *skb = &s;

    // ---- transmit: build the packet from the inside out ----
    skb_reserve(skb, 48);                          // room for 14 + 20 + 8 = 42 bytes of headers
    show("skb_reserve(48)", skb);
    memcpy(skb_put(skb, 4), "ping", 4);            // payload goes after the data
    show("skb_put(4)", skb);
    memset(skb_push(skb, 8), 0x08, 8);             // UDP header in front (bytes 0x08 as a marker)
    show("skb_push(8)  UDP", skb);
    memset(skb_push(skb, 20), 0x45, 20);           // IPv4 header (0x45 = version 4, IHL 5)
    show("skb_push(20) IPv4", skb);
    memset(skb_push(skb, 14), 0xee, 14);           // Ethernet header
    show("skb_push(14) Eth", skb);

    // ---- receive: each layer strips its own header and passes the rest up ----
    skb_pull(skb, 14);  show("skb_pull(14) Eth", skb);
    skb_pull(skb, 20);  show("skb_pull(20) IPv4", skb);
    skb_pull(skb, 8);   show("skb_pull(8)  UDP", skb);
    printf("payload now at data: %.4s\\n", (const char *)skb->data);

    // pulling more than len is refused without touching the skb
    if (skb_pull(skb, 100) == NULL) printf("skb_pull(100) returned NULL, len still %u\\n", skb->len);
    return 0;
}
` },
    internals: [
      '**Code.** The inline bodies in `skbuff.h` (Linux 7.0, not runnable here; debug-only checks shortened to "…"):\n```\nstatic inline void *__skb_put(struct sk_buff *skb, unsigned int len)\n{\n\tvoid *tmp = skb_tail_pointer(skb);\n\tSKB_LINEAR_ASSERT(skb);\n\tskb->tail += len;\n\tskb->len  += len;\n\treturn tmp;\n}\n\nstatic inline void *__skb_push(struct sk_buff *skb, unsigned int len)\n{\n\t…\n\tskb->data -= len;\n\t…\n\tskb->len  += len;\n\treturn skb->data;\n}\n\nstatic inline void *__skb_pull(struct sk_buff *skb, unsigned int len)\n{\n\t…\n\tskb->len -= len;\n\tif (unlikely(skb->len < skb->data_len)) {\n\t\t…\n\t\tBUG();\n\t}\n\treturn skb->data += len;\n}\n```\nThe lab shows the full listing.',
      '**Linear check.** Put is the only one of the three that asserts the skb is **linear** (`SKB_LINEAR_ASSERT`). You cannot append to the linear tail when the packet continues in page fragments, because the new bytes would land in the middle of the packet. Push and pull work at the front, which is always in the linear part.',
      '**Bounds check.** The model checks `n > headroom` before moving data, while the kernel moves first and then compares `data < head`. Both detect the same error. The model does it the other way round because in C, moving a pointer to before the start of its array is undefined behaviour. The kernel is compiled with flags and assumptions (a flat address space) that make the subtract-then-compare idiom safe for it.',
      '**Who pushes and pulls.** On transmit, `__tcp_transmit_skb()` pushes the TCP header (20 bytes plus options), `__ip_queue_xmit()` pushes the IPv4 header, and `neigh_hh_output()` or `dev_hard_header()` → `eth_header()` pushes the Ethernet header (14 bytes). On receive, `eth_type_trans()` pulls 14 in the driver and `ip_local_deliver_finish()` pulls the IP header length. TCP finds its header through `skb->transport_header` and pulls it later, in `tcp_data_queue()`, when the payload is queued on the socket.',
      '**Defend.** `skb_over_panic` and `skb_under_panic` are real bugs in real drivers and tunnels. The usual cause is assuming headroom that is not there, for example a packet that arrived from a device with a smaller `needed_headroom` and is then encapsulated. The defensive pattern is `if (skb_cow_head(skb, extra)) goto drop;` before pushing.',
    ],
    experiments: [
      'In the program, change `skb_reserve(skb, 48)` to `skb_reserve(skb, 40)`. Which push fails, and what headroom does the panic message report?',
      'Add `skb_pull(skb, 4)` after the UDP pull. What does the payload print now, and what is len?',
      'In the lab, choose Receive, step to the end, then apply skb_push 8 with contents "UDP header". The UDP bytes come back into the packet unchanged. Push after pull is how a layer "un-strips" a header, for example before handing a packet back to a tap.',
      'In the lab, try skb_put with more bytes than the tailroom and read the skb_over_panic note.',
    ],
    debug: {
      brief: 'A transmit function reserves room "for the link-layer header" and then adds UDP, IPv4 and Ethernet headers. It dies after the UDP header. The process is killed by SIGABRT, standing in for the kernel\'s BUG().',
      code: `// MODEL: a driver-style transmit function builds a UDP packet in an sk_buff.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define ETH_HLEN 14
#define IP_HLEN  20
#define UDP_HLEN 8

struct sk_buff { unsigned int len, tail, end; unsigned char *head, *data; };

static void panic(const char *which, const struct sk_buff *skb, unsigned int n) {
    printf("%s: len %u, headroom %td\\n", which, n, skb->data - skb->head);
    fflush(stdout);
    abort();                                   // the kernel would BUG() here
}
unsigned char *skb_put(struct sk_buff *skb, unsigned int n) {
    unsigned char *p = skb->head + skb->tail;
    if (skb->tail + n > skb->end) panic("skb_over_panic", skb, n);
    skb->tail += n; skb->len += n;
    return p;
}
unsigned char *skb_push(struct sk_buff *skb, unsigned int n) {
    if (n > (unsigned int)(skb->data - skb->head)) panic("skb_under_panic", skb, n);
    skb->data -= n; skb->len += n;
    return skb->data;
}
void skb_reserve(struct sk_buff *skb, unsigned int n) { skb->data += n; skb->tail += n; }

int main(void) {
    unsigned char buf[128];
    struct sk_buff s = { 0, 0, sizeof buf, buf, buf }, *skb = &s;

    skb_reserve(skb, ETH_HLEN);                // "leave room for the link-layer header"
    memcpy(skb_put(skb, 5), "hello", 5);
    printf("payload added, len %u\\n", skb->len);
    memset(skb_push(skb, UDP_HLEN), 0, UDP_HLEN);
    printf("UDP header added, len %u\\n", skb->len);
    memset(skb_push(skb, IP_HLEN), 0, IP_HLEN);
    printf("IPv4 header added, len %u\\n", skb->len);
    memset(skb_push(skb, ETH_HLEN), 0, ETH_HLEN);
    printf("Ethernet header added, len %u\\n", skb->len);
    return 0;
}
`, realOnly: true,
      hint: 'Add up every header that will be pushed. How much headroom was reserved?',
      rootCause: 'Only ETH_HLEN (14) bytes were reserved, but 8 + 20 + 14 = 42 bytes are pushed. After UDP (8) only 6 bytes of headroom remain, so the IPv4 push hits skb_under_panic: "len 20, headroom 6".',
      fix: 'Reserve room for every header that will be added: `skb_reserve(skb, ETH_HLEN + IP_HLEN + UDP_HLEN)`; in the kernel use `LL_RESERVED_SPACE(dev) + sizeof(struct iphdr) + sizeof(struct udphdr)`, or call `skb_cow_head()` before a push whose room is not guaranteed.',
    },
    quiz: [
      { q: 'An skb has data at offset 48, tail at 60, len 12. After skb_push(skb, 20), what are data, tail and len?', options: ['28, 60, 32', '68, 60, 32', '28, 40, 12', '48, 80, 32'], answer: 0, explain: 'push moves only data (back by 20) and adds 20 to len. tail does not move.' },
      { q: 'What does skb_put(skb, 8) return?', options: ['The new tail', 'The old tail: where the 8 new bytes must be written', 'The new data', 'The number of bytes added'], answer: 1, explain: 'It returns the position before the move, so the caller can write the new bytes there: `memcpy(skb_put(skb, 8), src, 8)`.' },
      { q: 'skb->len is 12 and code calls skb_pull(skb, 20). What happens?', options: ['skb_under_panic', 'It returns NULL and the skb is unchanged', 'len wraps around', 'data moves past tail'], answer: 1, explain: 'skb_pull refuses to pull more than len and returns NULL; only the unchecked __skb_pull would BUG().' },
      { q: 'After the receive path pulled the 14-byte Ethernet header, where are those 14 bytes?', options: ['Freed', 'Overwritten with zeros', 'Still in the buffer, now part of the headroom', 'Copied to skb->cb'], answer: 2, explain: 'Pull moves data only. The bytes stay in place; skb_mac_header(skb) still points at them.' },
    ],
    practical: { task: 'A buffer has 48 bytes of headroom. The packet gets a UDP header (8), an IPv4 header (20) and an Ethernet header (14) pushed in front. How many bytes of headroom are left?', accept: ['6', '6 bytes'], hint: 'Each push consumes headroom equal to its length.', explain: '48 - 8 - 20 - 14 = 6, exactly what the program prints as "headroom= 6" after the Ethernet push.' },
    revisitedIn: ['m13-vlan', 'm13-tx'],
  }),

  /* ------------------------------------------------------------------ 4 */
  L({
    id: 'm13-nonlinear', title: 'Nonlinear skbs: page fragments, frag_list and pskb_may_pull',
    summary: 'Big packets are not stored in one contiguous buffer: a small linear head is followed by page fragments described in skb_shared_info. **Pull a header into the linear part before reading it through skb->data.**',
    prerequisites: ['m13-skbops'],
    intro: [
      'So far the whole packet sat between data and tail in one buffer: a **linear skb**. That is wasteful for big packets. A 64 KB TCP send would need a 64 KB physically contiguous allocation, which is slow and can fail on a fragmented machine. A NIC that receives into 4 KB pages would have to copy every page into one big buffer. So an skb may also carry data **outside** its main buffer, like a parcel with a cover letter in hand and the rest in labelled boxes. This is what makes zero-copy designs possible: `sendfile()` and `MSG_ZEROCOPY` attach page cache or user pages as fragments, and GSO (lesson 16) builds 64 KB TCP packets out of page fragments that the NIC reads directly with **scatter-gather DMA**.',
      'The extra data is described in **struct skb_shared_info**, which lives at `end`. Its `frags[]` array lists the pieces: each **page fragment** (`skb_frag_t`) is a page (a `netmem` reference in 7.0), an offset in that page and a length. The array holds up to **MAX_SKB_FRAGS** entries (17 on the course machine\'s kernel: `CONFIG_MAX_SKB_FRAGS=17`), and `nr_frags` says how many are used. A second mechanism, `frag_list`, chains whole extra skbs; IP reassembly and some GRO paths use it.',
      'Two lengths tell you the shape. `skb->len` is **all** the bytes of the packet. `skb->data_len` is the bytes that are **not** in the linear part (frags plus frag_list). The linear part is therefore `skb_headlen(skb) = len - data_len`. An skb with `data_len != 0` is a **nonlinear skb**, and `skb_is_nonlinear()` returns true. Its tailroom counts as 0: you cannot `skb_put` onto it.',
      'One rule keeps you out of trouble: **you may only dereference skb->data for bytes that are in the linear part.** Some drivers copy just the first 128 or 256 bytes into the head and leave the rest in pages. So a protocol that wants to read its header calls `pskb_may_pull(skb, needed)` first. If those bytes are already linear it returns true at once. Otherwise it moves bytes out of the fragments into the head (reallocating the head if needed) and returns true, or false if the packet is too short. For reading without modifying, `skb_header_pointer()` copies the bytes into a local buffer when they are not linear.',
    ],
    terms: [
      { term: 'Linear skb', meaning: 'All packet bytes are between data and tail in the main buffer (data_len == 0).' },
      { term: 'Nonlinear skb', meaning: 'Some bytes live in page fragments or a frag_list (data_len > 0).' },
      { term: 'Page fragment (skb_frag_t)', meaning: 'A {page, offset, length} triple naming part of a memory page that holds packet bytes.' },
      { term: '`nr_frags`', meaning: 'Number of used entries in skb_shinfo(skb)->frags[].' },
      { term: 'MAX_SKB_FRAGS', meaning: 'Capacity of frags[]: a build option, 17 by default.' },
      { term: '`frag_list`', meaning: 'A chain of additional skbs whose data continues the packet.' },
      { term: '`data_len`', meaning: 'Bytes of the packet outside the linear part.' },
      { term: '`skb_headlen()`', meaning: 'len - data_len: the bytes reachable through skb->data.' },
      { term: '`pskb_may_pull()`', meaning: 'Makes the first n bytes linear (pulling them from fragments if needed) so they can be read through skb->data.' },
      { term: '`skb_header_pointer()`', meaning: 'Returns a pointer to n bytes at an offset, copying them to a caller buffer if they are not linear.' },
      { term: 'Scatter-gather DMA', meaning: 'A NIC feature: one packet is read from (or written to) several separate memory areas.' },
    ],
    program: { realOnly: true, note: 'A user-space MODEL of a nonlinear skb: a 10-byte linear head and two "pages" (64 bytes each to keep it small). Step through copy_bits, which walks head then fragments the way skb_copy_bits does, and may_pull, which moves bytes from frag 0 into the head. Watch len stay 100 while data_len and headlen change.', code: `// A user-space MODEL of a nonlinear sk_buff: a small linear head plus page
// fragments described in skb_shared_info. Not kernel code. Field names follow
// Linux 7.0: len, data_len, skb_headlen(), skb_shinfo()->nr_frags and frags[]
// (each frag is {page, offset, len}); pskb_may_pull() is simplified.
#include <stdio.h>
#include <string.h>

#define MAX_FRAGS 4
#define PAGE 64                          // tiny "pages" so the output stays short

struct frag { unsigned char *page; unsigned int offset, size; };
struct shinfo { unsigned int nr_frags; struct frag frags[MAX_FRAGS]; };
struct sk_buff {
    unsigned int len;                    // ALL bytes: linear part + fragments
    unsigned int data_len;               // bytes that live in fragments only
    unsigned char *data;                 // start of the linear part
    unsigned int tail_room;              // free bytes after the linear data
    struct shinfo shinfo;                // the kernel keeps this at head + end
};

unsigned int skb_headlen(const struct sk_buff *skb) { return skb->len - skb->data_len; }
int skb_is_nonlinear(const struct sk_buff *skb) { return skb->data_len != 0; }

// copy \`n\` packet bytes starting at \`off\` into out, walking head then frags
// (what skb_copy_bits/skb_header_pointer do when bytes are not linear)
int copy_bits(const struct sk_buff *skb, unsigned int off, unsigned char *out, unsigned int n) {
    unsigned int pos = 0, done = 0, hl = skb_headlen(skb);
    for (unsigned int i = 0; i < hl && done < n; i++, pos++)
        if (pos >= off) out[done++] = skb->data[i];
    for (unsigned int f = 0; f < skb->shinfo.nr_frags && done < n; f++) {
        const struct frag *fr = &skb->shinfo.frags[f];
        for (unsigned int i = 0; i < fr->size && done < n; i++, pos++)
            if (pos >= off) out[done++] = fr->page[fr->offset + i];
    }
    return done == n ? 0 : -1;
}

// make the first n bytes linear: move bytes out of frag 0 into the head
// (the idea of pskb_may_pull / __pskb_pull_tail, without reallocation)
int may_pull(struct sk_buff *skb, unsigned int n) {
    unsigned int hl = skb_headlen(skb);
    if (n <= hl) return 1;               // already linear: nothing to do
    if (n > skb->len) return 0;
    unsigned int need = n - hl;
    struct frag *fr = &skb->shinfo.frags[0];
    if (need > skb->tail_room || need > fr->size) return 0;
    memcpy(skb->data + hl, fr->page + fr->offset, need);
    fr->offset += need;
    fr->size   -= need;
    skb->data_len  -= need;
    skb->tail_room -= need;
    return 1;
}

void show(const char *what, const struct sk_buff *skb) {
    printf("%-26s len=%3u data_len=%3u headlen=%2u nonlinear=%d frags:",
           what, skb->len, skb->data_len, skb_headlen(skb), skb_is_nonlinear(skb));
    for (unsigned int f = 0; f < skb->shinfo.nr_frags; f++)
        printf(" [off %u, %u B]", skb->shinfo.frags[f].offset, skb->shinfo.frags[f].size);
    printf("\\n");
}

int main(void) {
    unsigned char head[64], page0[PAGE], page1[PAGE];
    // a 100-byte packet as a NIC might deliver it: 10 bytes copied into the head,
    // the rest left in two receive pages (no copy)
    unsigned char pkt[100];
    for (int i = 0; i < 100; i++) pkt[i] = (unsigned char)i;
    memcpy(head, pkt, 10);
    memcpy(page0, pkt + 10, 50);
    memcpy(page1 + 8, pkt + 60, 40);    // the second frag starts 8 bytes into its page

    struct sk_buff skb = { .len = 100, .data_len = 90, .data = head, .tail_room = 54 };
    skb.shinfo.nr_frags = 2;
    skb.shinfo.frags[0] = (struct frag){ page0, 0, 50 };
    skb.shinfo.frags[1] = (struct frag){ page1, 8, 40 };
    show("as received", &skb);

    // bytes 14..33 (an IPv4 header) are not in the head: data[14] would read garbage
    unsigned char ip[20];
    if (copy_bits(&skb, 14, ip, 20) == 0)
        printf("copied bytes 14..33 across head+frags: first %u, last %u\\n", ip[0], ip[19]);

    // a protocol that wants to use skb->data directly must pull the header in first
    if (may_pull(&skb, 34)) show("after may_pull(34)", &skb);
    printf("now data[14] = %u and data[33] = %u (read directly)\\n", skb.data[14], skb.data[33]);

    // the total never changed: only where the bytes live
    unsigned char last;
    copy_bits(&skb, 99, &last, 1);
    printf("byte 99 is still %u (in frag 1)\\n", last);
    return 0;
}
` },
    internals: [
      '**Layout.** The real layout (Linux 7.0 `include/linux/skbuff.h`, not runnable here):\n```\ntypedef struct skb_frag {\n\tnetmem_ref netmem;\n\tunsigned int len;\n\tunsigned int offset;\n} skb_frag_t;\n\nstruct skb_shared_info {\n\t__u8\t\tflags;\n\t__u8\t\tmeta_len;\n\t__u8\t\tnr_frags;\n\t__u8\t\ttx_flags;\n\tunsigned short\tgso_size;\n\tunsigned short\tgso_segs;\n\tstruct sk_buff\t*frag_list;\n\t…\n\tunsigned int\tgso_type;\n\tu32\t\ttskey;\n\t…\n\tatomic_t\tdataref;\n\t…\n\t/* must be last field, see pskb_expand_head() */\n\tskb_frag_t\tfrags[MAX_SKB_FRAGS];\n};\n```\n`skb_shinfo(skb)` is just `(struct skb_shared_info *)skb_end_pointer(skb)`.',
      '**Measure.** `skb_is_nonlinear()` is literally `return skb->data_len;` and `skb_headlen()` is `return skb->len - skb->data_len;`. `skb_tailroom()` returns 0 for a nonlinear skb, which is why `skb_put` asserts linearity.',
      '**Pull.** `pskb_may_pull()` calls `__pskb_pull_tail()` when the bytes are not all linear. That function may **reallocate the head** to make room, so every pointer you computed into the old skb->data (for example a saved `struct iphdr *iph`) is stale afterwards. The kernel pattern: call pskb_may_pull first, then compute header pointers, and recompute them after any later pull. Getting this wrong is a classic use-after-free.',
      '**Linearize.** Sometimes code needs the whole packet contiguous (an old driver without scatter-gather, some crypto). `skb_linearize(skb)` copies everything into one new buffer. It is expensive and can fail under memory pressure, so the fast path avoids it.',
      '**Receive into pages.** Many drivers use the **page_pool** allocator to recycle RX pages. They build skbs with `napi_build_skb()` around the page (the head is inside the page), or with `napi_alloc_skb()` plus `skb_add_rx_frag()` for header split. `skb_add_rx_frag()` appends a fragment and updates len, data_len and truesize together.',
    ],
    experiments: [
      'In the program, call `may_pull(&skb, 60)`. Predict whether it succeeds (hint: the model only takes bytes from frag 0, and frag 0 had 50 bytes), then run.',
      'Change the received layout so the head holds 34 bytes: copy `pkt` 0..33 into head and adjust frag 0 to start at 34. Now `may_pull(&skb, 34)` has nothing to do. Check that it returns early.',
      'Add a third fragment and make copy_bits read the last byte from it. What must change in nr_frags and in len?',
    ],
    debug: {
      brief: 'A receive function reads the IPv4 header straight through skb->data. The driver copied only the Ethernet header into the linear head, and every packet is dropped as malformed even though the bytes in the page are a perfect IPv4 header.',
      code: `// MODEL of a nonlinear sk_buff: 14 bytes in the linear head, the rest in a page fragment.
#include <stdio.h>
#include <string.h>

struct frag { unsigned char *page; unsigned int offset, size; };
struct sk_buff { unsigned int len, data_len; unsigned char *data; struct frag frag0; };

unsigned int skb_headlen(const struct sk_buff *skb) { return skb->len - skb->data_len; }

int ip_rcv(struct sk_buff *skb) {
    const unsigned char *iph = skb->data + 14;        // IPv4 header right after Ethernet
    unsigned int version = iph[0] >> 4;
    if (version != 4) {
        printf("ip_rcv: version %u, header length %u: dropped as malformed\\n", version, (iph[0] & 15) * 4);
        return -1;
    }
    printf("ip_rcv: IPv4, protocol %u\\n", iph[9]);
    return 0;
}

int main(void) {
    unsigned char head[64] = {0}, page[2048] = {0};
    unsigned char eth[14] = { 0x02,0,0,0,0,0xbb, 0x02,0,0,0,0,0xaa, 0x08,0x00 };
    unsigned char ip[20]  = { 0x45,0x00,0x00,0x54, 0,0,0x40,0, 0x40,0x01,0,0, 10,0,0,1, 10,0,0,2 };
    memcpy(head, eth, 14);                            // the driver copied only the MAC header
    memcpy(page, ip, 20);                             // IP header and payload stay in the page
    struct sk_buff skb = { .len = 14 + 84, .data_len = 84, .data = head, .frag0 = { page, 0, 84 } };

    printf("len %u, headlen %u, in frags %u\\n", skb.len, skb_headlen(&skb), skb.data_len);
    ip_rcv(&skb);
    return 0;
}
`, realOnly: true,
      hint: 'Print skb_headlen(). Which offsets can safely be read through skb->data?',
      rootCause: 'headlen is 14: only the Ethernet header is linear. The IPv4 header is in frag 0, so `skb->data + 14` points past the linear data into unused head memory (zeros here; in the kernel, whatever was left there). Version 0 is read and the packet dropped.',
      fix: 'Make the header linear before using it: `if (!pskb_may_pull(skb, 14 + sizeof(struct iphdr))) goto drop;` and only then compute the header pointer. Real ip_rcv does exactly this, then pulls again for the full header length (ihl * 4).',
    },
    quiz: [
      { q: 'An skb has len 1500 and data_len 1372. How many bytes can be read through skb->data?', options: ['1500', '1372', '128', '0'], answer: 2, explain: 'skb_headlen = len - data_len = 128.' },
      { q: 'What does skb_tailroom() return for a nonlinear skb?', options: ['end - tail', '0', 'data_len', 'It crashes'], answer: 1, explain: 'skb_tailroom is `skb_is_nonlinear(skb) ? 0 : skb->end - skb->tail`: you cannot append to the linear tail of a packet that continues in fragments.' },
      { q: 'Code saves `iph = ip_hdr(skb)`, then calls pskb_may_pull(skb, 60), then reads iph->ttl. What is the risk?', options: ['None', 'pskb_may_pull may have reallocated the head, so iph can point at freed memory', 'pskb_may_pull clears the header', 'ttl is in a fragment'], answer: 1, explain: '__pskb_pull_tail may allocate a new head and free the old one. Recompute header pointers after any pull.' },
      { q: 'Why does the kernel use page fragments for a 64 KB TCP send instead of one 64 KB buffer?', options: ['Page fragments are faster to checksum', 'A 64 KB physically contiguous allocation is expensive and may fail; pages can be used directly and read by the NIC with scatter-gather', 'Because MTU is 1500', 'TCP requires it'], answer: 1, explain: 'Contiguous high-order allocations are costly. Fragments let the stack (and sendfile/zerocopy) reference existing pages.' },
    ],
    practical: { task: 'Which helper must you call so that the first n bytes of an skb can be read through skb->data? (function name)', accept: ['pskb_may_pull', 'pskb_may_pull()', 'pskb_may_pull(skb, n)'], hint: 'It "may pull" bytes into the linear part.', explain: '`pskb_may_pull(skb, n)` returns true once the first n bytes are linear, pulling them from fragments if necessary.' },
    revisitedIn: ['m13-offload'],
  }),

  /* ------------------------------------------------------------------ 5 */
  L({
    id: 'm13-netdev', title: 'struct net_device and net_device_ops',
    summary: 'The kernel represents a network interface as a struct net_device. A driver plugs into the core through a table of callbacks: ndo_open, ndo_stop, ndo_start_xmit, ndo_change_mtu and about ninety more.',
    prerequisites: ['m13-netsrc', 'm3-struct'],
    intro: [
      'Every interface in `ip link` (eth0, lo, docker0, a veth, a VLAN device) is a **struct net_device** in the kernel. It holds the interface\'s identity: name, **ifindex** and MAC address (`dev_addr`). It holds its configuration: the **MTU** (`mtu`) and `flags` such as **IFF_UP**. It also holds its capabilities (`features`, the offloads it can do), its queues (number of RX and TX queues, the qdisc on each), statistics, and a pointer to driver-private memory. On the course machine\'s 7.0 kernel the struct is 2752 bytes. You can see the core\'s view from user space: `ip -d link show lo` (iproute2-6.1.0) printed `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000`, followed by details including `minmtu 0 maxmtu 0 ... numtxqueues 1 numrxqueues 1 gso_max_size 65536 gso_max_segs 65535 tso_max_size 524280`. Each of those is a net_device field.',
      'The core never knows how a particular NIC works. Every driver provides a **struct net_device_ops**: a table of function pointers whose names start with `ndo_`. **The core reaches the driver only through this table.** When you run `ip link set eth0 up`, the core\'s `dev_open()` calls `dev->netdev_ops->ndo_open(dev)`, and the driver allocates its rings and enables interrupts. To send a packet the core calls `ndo_start_xmit(skb, dev)`. Changing the MTU calls `ndo_change_mtu`. This is the C dispatch-table pattern at kernel scale: the 7.0 struct has 93 callbacks (744 bytes of pointers).',
      'A driver creates a device in its probe function. `dev = alloc_etherdev(sizeof(struct my_priv))` allocates the net_device with room for the driver\'s private struct after it (`netdev_priv(dev)` returns it) and fills Ethernet defaults (MTU 1500, broadcast address). The driver sets `dev->netdev_ops = &my_ops`, `dev->ethtool_ops` and the features. Then it calls `register_netdev(dev)`, which picks a name (from a pattern like `eth%d`) and an ifindex and makes the device visible. `unregister_netdev()` and `free_netdev()` undo it.',
      'Two kinds of state matter. **Administrative state** is what you asked for: `ip link set dev up` sets `IFF_UP` after `ndo_open` succeeds. **Operational state** is whether the device can actually pass traffic: the driver calls `netif_carrier_on()` when the PHY reports a link and `netif_carrier_off()` when the cable is pulled. `ip link` shows both: `<BROADCAST,MULTICAST,UP,LOWER_UP>` means up and carrier present.',
    ],
    terms: [
      { term: 'struct net_device', meaning: 'The kernel object for one network interface: name, ifindex, MAC, MTU, flags, features, queues, stats, driver ops.' },
      { term: 'struct net_device_ops', meaning: 'The driver\'s table of `ndo_*` callbacks, through which the core operates the device.' },
      { term: '`ndo_open` / `ndo_stop`', meaning: 'Called when the interface is brought up / down: allocate or free rings, enable or disable interrupts.' },
      { term: '`ndo_start_xmit`', meaning: 'Called to transmit one skb. Returns NETDEV_TX_OK (driver took it) or NETDEV_TX_BUSY (try again later).' },
      { term: 'ifindex', meaning: 'A small integer that identifies an interface within its network namespace. lo is 1.' },
      { term: 'IFF_UP', meaning: 'Flag bit 0x1: the interface is administratively up.' },
      { term: 'Carrier', meaning: 'Link presence reported by the driver (`netif_carrier_on/off`), shown as LOWER_UP.' },
      { term: '`alloc_etherdev()` / `register_netdev()`', meaning: 'Allocate a net_device with Ethernet defaults plus private space / make it visible to the system.' },
      { term: '`netdev_priv()`', meaning: 'Returns the driver-private area allocated right after the net_device.' },
      { term: 'MTU', meaning: 'Maximum Transmission Unit: the largest L3 packet the device sends. 1500 by default on Ethernet.' },
    ],
    program: { realOnly: true, note: 'A user-space MODEL of a net_device with a four-callback ops table and a "toy" driver. Step into dev_open, xmit_one and dev_set_mtu and watch each one jump through dev->netdev_ops into the driver. The return values -100 and -22 stand for -ENETDOWN and -EINVAL.', code: `// A user-space MODEL of struct net_device and struct net_device_ops. Not kernel code.
// The kernel's versions (Linux 7.0, include/linux/netdevice.h) have about 200
// fields and 93 callbacks; this keeps the few that show the idea: the core
// calls the driver only through the ops table.
#include <stdio.h>
#include <string.h>

#define IFF_UP 0x1                         // same value as in <linux/if.h>
enum netdev_tx { NETDEV_TX_OK = 0x00, NETDEV_TX_BUSY = 0x10 };

struct sk_buff { unsigned int len; };
struct net_device;

struct net_device_ops {                    // the driver fills this in
    int  (*ndo_open)(struct net_device *dev);
    int  (*ndo_stop)(struct net_device *dev);
    enum netdev_tx (*ndo_start_xmit)(struct sk_buff *skb, struct net_device *dev);
    int  (*ndo_change_mtu)(struct net_device *dev, int new_mtu);
};

struct net_device {
    char name[16];                         // IFNAMSIZ is 16
    int ifindex;
    unsigned int flags;
    unsigned int mtu, min_mtu, max_mtu;
    unsigned long tx_packets, tx_bytes;    // the real ones live in dev->stats / per-CPU stats
    const struct net_device_ops *netdev_ops;
};

/* ---------------- the "driver" ---------------- */
static int toy_open(struct net_device *dev) {
    printf("  toy: %s open: enable RX/TX rings and interrupts\\n", dev->name);
    return 0;
}
static int toy_stop(struct net_device *dev) {
    printf("  toy: %s stop: disable interrupts, free rings\\n", dev->name);
    return 0;
}
static enum netdev_tx toy_xmit(struct sk_buff *skb, struct net_device *dev) {
    dev->tx_packets++;
    dev->tx_bytes += skb->len;
    printf("  toy: %s xmit %u bytes -> descriptor ring\\n", dev->name, skb->len);
    return NETDEV_TX_OK;                   // the driver now owns (and later frees) the skb
}
static int toy_change_mtu(struct net_device *dev, int new_mtu) {
    printf("  toy: %s mtu %u -> %d\\n", dev->name, dev->mtu, new_mtu);
    dev->mtu = (unsigned int)new_mtu;
    return 0;
}
static const struct net_device_ops toy_ops = {
    .ndo_open = toy_open, .ndo_stop = toy_stop,
    .ndo_start_xmit = toy_xmit, .ndo_change_mtu = toy_change_mtu,
};

/* ---------------- the "core" (net/core/dev.c does this) ---------------- */
int dev_open(struct net_device *dev) {
    if (dev->flags & IFF_UP) return 0;
    int err = dev->netdev_ops->ndo_open ? dev->netdev_ops->ndo_open(dev) : 0;
    if (!err) dev->flags |= IFF_UP;
    return err;
}
int dev_set_mtu(struct net_device *dev, int new_mtu) {
    if (new_mtu < (int)dev->min_mtu || new_mtu > (int)dev->max_mtu) return -22;  // -EINVAL
    if (dev->netdev_ops->ndo_change_mtu) return dev->netdev_ops->ndo_change_mtu(dev, new_mtu);
    dev->mtu = (unsigned int)new_mtu;
    return 0;
}
int xmit_one(struct sk_buff *skb, struct net_device *dev) {
    if (!(dev->flags & IFF_UP)) return -100;                                     // -ENETDOWN
    return dev->netdev_ops->ndo_start_xmit(skb, dev);
}
void dev_close(struct net_device *dev) {
    if (!(dev->flags & IFF_UP)) return;
    if (dev->netdev_ops->ndo_stop) dev->netdev_ops->ndo_stop(dev);
    dev->flags &= ~IFF_UP;
}

int main(void) {
    struct net_device dev = { .ifindex = 2, .mtu = 1500, .min_mtu = 68, .max_mtu = 9000,
                              .netdev_ops = &toy_ops };
    strcpy(dev.name, "toy0");              // register_netdev() would pick "eth%d" etc.

    struct sk_buff a = { 60 }, b = { 1514 };
    printf("xmit while down: %d\\n", xmit_one(&a, &dev));
    int err = dev_open(&dev);              // call first: argument evaluation order is unspecified
    printf("dev_open: %d, flags=0x%x\\n", err, dev.flags);
    printf("xmit a: %d\\n", xmit_one(&a, &dev));
    printf("xmit b: %d\\n", xmit_one(&b, &dev));
    printf("set mtu 9000: %d\\n", dev_set_mtu(&dev, 9000));
    printf("set mtu 20: %d (below min_mtu)\\n", dev_set_mtu(&dev, 20));
    dev_close(&dev);
    printf("%s: ifindex %d mtu %u flags 0x%x tx_packets %lu tx_bytes %lu\\n",
           dev.name, dev.ifindex, dev.mtu, dev.flags, dev.tx_packets, dev.tx_bytes);
    return 0;
}
` },
    internals: [
      '**The table.** Excerpt of the real table (Linux 7.0 `include/linux/netdevice.h`, not runnable here; parameter lists after the first few shortened to "…"):\n```\nstruct net_device_ops {\n\tint\t\t\t(*ndo_init)(struct net_device *dev);\n\tvoid\t\t\t(*ndo_uninit)(struct net_device *dev);\n\tint\t\t\t(*ndo_open)(struct net_device *dev);\n\tint\t\t\t(*ndo_stop)(struct net_device *dev);\n\tnetdev_tx_t\t\t(*ndo_start_xmit)(struct sk_buff *skb,\n\t\t\t\t\t\t  struct net_device *dev);\n\tnetdev_features_t\t(*ndo_features_check)(…);\n\tu16\t\t\t(*ndo_select_queue)(…);\n\tvoid\t\t\t(*ndo_set_rx_mode)(struct net_device *dev);\n\tint\t\t\t(*ndo_set_mac_address)(…);\n\tint\t\t\t(*ndo_validate_addr)(…);\n\tint\t\t\t(*ndo_eth_ioctl)(…);\n\tint\t\t\t(*ndo_change_mtu)(struct net_device *dev,\n\t\t\t\t\t\t  int new_mtu);\n\tvoid\t\t\t(*ndo_tx_timeout)(…);\n\tvoid\t\t\t(*ndo_get_stats64)(…);\n\t…\n\tint\t\t\t(*ndo_vlan_rx_add_vid)(…);\n\t…\n\tint\t\t\t(*ndo_setup_tc)(…);\n\t…\n\tint\t\t\t(*ndo_fdb_add)(…);\n\t…\n\tint\t\t\t(*ndo_bpf)(…);\n\tint\t\t\t(*ndo_xdp_xmit)(…);\n\t…\n};\n```\nUnused callbacks are left NULL and the core checks before calling.',
      '**Transmit.** The contract is `enum netdev_tx { __NETDEV_TX_MIN = INT_MIN, NETDEV_TX_OK = 0x00, NETDEV_TX_BUSY = 0x10 };`. NETDEV_TX_OK means the driver owns the skb and will free it, normally when the NIC reports completion. NETDEV_TX_BUSY means "I did not take it", and the core requeues it. Drivers should almost never need it, because they stop the queue before the ring fills (lesson 7).',
      '**Change the MTU.** MTU changes go through `dev_set_mtu()`. It checks `min_mtu <= new <= max_mtu` (-EINVAL otherwise), then calls `ndo_change_mtu` if the driver has one, and otherwise just stores the new value. When the driver provides the callback, the driver is responsible for storing it (`WRITE_ONCE(dev->mtu, new_mtu)`). Forgetting that is the bug in this lesson\'s debug challenge.',
      '**Other tables.** More ops tables hang off the same device. `dev->ethtool_ops` is what `ethtool` talks to: link settings, ring sizes, offloads, statistics. `dev->header_ops` builds the link-layer header (`eth_header_ops` for Ethernet). Switch ASIC ports also use `switchdev` notifiers. Drivers for SONiC-style switches create one net_device per front-panel port.',
      '**Features.** `dev->hw_features` are offloads the device can toggle; `dev->features` are the ones currently on. `ethtool -k` prints them (lesson 16). The core consults them on every transmit, for example to decide whether to segment in software.',
    ],
    experiments: [
      'In the program, set `.ndo_change_mtu = NULL` in toy_ops. dev_set_mtu now stores the MTU itself. Check the final line.',
      'Call `xmit_one(&a, &dev)` after dev_close and predict the return value.',
      'Add an `ndo_get_stats` callback to the ops table that prints tx_packets and tx_bytes, and call it from main through `dev.netdev_ops`.',
      'On a Linux machine run `ip -d link show` and match the fields to the struct: mtu, minmtu/maxmtu, qdisc, numtxqueues, gso_max_size.',
    ],
    debug: {
      brief: 'A driver\'s MTU callback reprograms the hardware for jumbo frames and returns 0. dev_set_mtu reports success, but `ip link` (the last line) still shows mtu 1500, and the stack keeps building 1500-byte packets.',
      code: `// MODEL: a driver's ndo_change_mtu callback, called by the core's dev_set_mtu().
#include <stdio.h>

struct net_device;
struct net_device_ops { int (*ndo_change_mtu)(struct net_device *dev, int new_mtu); };
struct net_device {
    char name[16];
    unsigned int mtu, min_mtu, max_mtu;
    unsigned int hw_frame_limit;           // what the "NIC" was programmed to accept
    const struct net_device_ops *netdev_ops;
};

static int toy_change_mtu(struct net_device *dev, int new_mtu) {
    // reprogram the hardware's maximum frame size: MTU + 14 (Ethernet) + 4 (FCS)
    dev->hw_frame_limit = (unsigned int)new_mtu + 18;
    printf("toy: hardware now accepts frames up to %u bytes\\n", dev->hw_frame_limit);
    return 0;
}
static const struct net_device_ops toy_ops = { .ndo_change_mtu = toy_change_mtu };

int dev_set_mtu(struct net_device *dev, int new_mtu) {
    if (new_mtu < (int)dev->min_mtu || new_mtu > (int)dev->max_mtu) return -22;
    if (dev->netdev_ops->ndo_change_mtu)               // the driver takes over completely
        return dev->netdev_ops->ndo_change_mtu(dev, new_mtu);
    dev->mtu = (unsigned int)new_mtu;
    return 0;
}

int main(void) {
    struct net_device dev = { "toy0", 1500, 68, 9000, 1518, &toy_ops };
    int err = dev_set_mtu(&dev, 9000);
    printf("dev_set_mtu(9000) returned %d\\n", err);
    printf("%s: mtu %u\\n", dev.name, dev.mtu);      // what \`ip link\` would report
    return 0;
}
`, realOnly: true,
      hint: 'When a driver provides ndo_change_mtu, who stores the new value in dev->mtu?',
      rootCause: 'dev_set_mtu hands the whole job to the driver when ndo_change_mtu exists. This callback updated the hardware limit but never wrote dev->mtu, so the core and `ip link` still see 1500 while the NIC accepts 9018-byte frames.',
      fix: 'Store the value in the callback after programming the hardware: `dev->mtu = new_mtu;` (in the kernel, `WRITE_ONCE(dev->mtu, new_mtu);`). Or drop the callback if no hardware programming is needed and let the core store it.',
    },
    quiz: [
      { q: 'You run `ip link set eth0 up`. Which driver callback runs?', options: ['ndo_start_xmit', 'ndo_open', 'ndo_init', 'probe'], answer: 1, explain: 'dev_open() calls ndo_open; IFF_UP is set only if it returns 0.' },
      { q: 'A driver returns NETDEV_TX_OK from ndo_start_xmit. Who must free the skb?', options: ['The core, immediately', 'The driver, normally after the NIC reports the transmission complete', 'The socket', 'Nobody'], answer: 1, explain: 'NETDEV_TX_OK transfers ownership to the driver.' },
      { q: 'What does `<BROADCAST,MULTICAST,UP,LOWER_UP>` tell you?', options: ['Up but no cable', 'Administratively up (IFF_UP) and carrier present (LOWER_UP)', 'Down', 'In promiscuous mode'], answer: 1, explain: 'UP is the administrative flag; LOWER_UP means the driver reported carrier.' },
      { q: 'Where does a driver keep its own per-device state (ring pointers, register base)?', options: ['In a global array', 'In the private area after the net_device, reached with netdev_priv(dev)', 'In skb->cb', 'In dev->name'], answer: 1, explain: 'alloc_etherdev(sizeof(priv)) allocates it; netdev_priv(dev) returns its address.' },
    ],
    practical: { task: 'Name the net_device_ops callback the core calls to hand a packet to the driver for transmission.', accept: ['ndo_start_xmit', 'ndo_start_xmit()', '.ndo_start_xmit'], hint: 'Its name says "start transmit".', explain: '`ndo_start_xmit(skb, dev)` is called by dev_hard_start_xmit() for every skb (or GSO super-packet) the device sends.' },
    revisitedIn: ['m13-tx', 'm13-vlan'],
  }),

  /* ------------------------------------------------------------------ 6 */
  L({
    id: 'm13-napi', title: 'The packet receive path and NAPI',
    summary: 'From the NIC to the socket: DMA into a descriptor ring, a short hard interrupt, NAPI polling in softirq context with a weight and a budget, then GRO, netif_receive_skb, IP and TCP.',
    prerequisites: ['m13-skbops', 'm13-netdev', 'm7-queue'],
    intro: [
      'Receiving a packet starts before it arrives. When the interface came up, the driver filled its **RX descriptor ring** with empty buffers: each descriptor holds the DMA address of a buffer the NIC may write into. A frame arrives. The NIC checks it, picks a queue (with **RSS**, by hashing the flow), writes the bytes into the next buffer by **DMA**, marks that descriptor "done", and raises an interrupt. An interrupt for every packet would melt the CPU at 10 million packets per second, so Linux uses **NAPI** ("New API"). The interrupt handler only **masks** the queue\'s interrupt and calls `napi_schedule()`, which puts the queue\'s **struct napi_struct** on this CPU\'s poll list and raises the **NET_RX softirq**. Then it returns.',
      'The real work happens a moment later in `net_rx_action()`, which calls the driver\'s **poll function** for each scheduled queue. The poll function processes done descriptors one by one: it wraps the buffer in an skb, calls `eth_type_trans()`, hands the skb to `napi_gro_receive()`, and refills the ring. It may process at most its **weight** (64 by default, `NAPI_POLL_WEIGHT`). **Finished early: complete and re-enable the interrupt. Used the whole weight: stay scheduled.** In the first case it calls `napi_complete_done()` and unmasks the interrupt, so the queue goes back to interrupt mode. In the second, more packets are probably waiting, so it will be polled again without any interrupt. Under load the NIC is polled; when idle it interrupts. That switch is the whole point of NAPI.',
      'One softirq run also has a **budget** shared by all queues on that CPU: `net.core.netdev_budget` packets (300) or `netdev_budget_usecs` microseconds (2000), whichever comes first. The course machine shows exactly these values in `/proc/sys/net/core/`. When the budget runs out with work left, the kernel counts a **time_squeeze** and continues later, so other work (and user programs) get the CPU.',
      'After the driver come the protocol layers, all still in softirq context. GRO may merge TCP segments. `__netif_receive_skb_core()` delivers copies to taps such as tcpdump, runs tc ingress, handles VLAN tags and bridge ports, and calls the packet_type for the EtherType. `ip_rcv()` validates and routes. `ip_local_deliver()` hands the packet to `tcp_v4_rcv()`, which queues the data on the socket and wakes the reader. Only `recv()` itself runs in the application\'s process. The lab walks every step.',
    ],
    terms: [
      { term: 'RX descriptor ring', meaning: 'A circular array shared with the NIC. Each entry points to a buffer the NIC may fill and has a "done" flag.' },
      { term: 'DMA', meaning: 'Direct Memory Access: the NIC reads and writes RAM itself, without the CPU copying.' },
      { term: 'NAPI', meaning: 'The kernel\'s interrupt-mitigation scheme: interrupt once, then poll the device until its queue is empty.' },
      { term: 'struct napi_struct', meaning: 'One NAPI context (usually one per RX queue): its poll function, weight, state and GRO lists.' },
      { term: '`napi_schedule()`', meaning: 'Puts a napi_struct on this CPU\'s poll list and raises NET_RX_SOFTIRQ (if it was not already scheduled).' },
      { term: 'Poll function', meaning: 'The driver callback `int poll(struct napi_struct *napi, int budget)`. It processes up to budget packets and returns how many it did.' },
      { term: 'Weight', meaning: 'The most packets one poll call may process: 64 by default.' },
      { term: 'Budget (netdev_budget)', meaning: 'The most packets (300) or time (2000 µs) one NET_RX softirq run may spend across all queues.' },
      { term: '`napi_complete_done()`', meaning: 'Called by a poll function that finished early: takes the queue off the poll list so its interrupt can be re-enabled.' },
      { term: 'time_squeeze', meaning: 'Counter in /proc/net/softnet_stat: times net_rx_action stopped with work still pending.' },
      { term: 'RSS', meaning: 'Receive Side Scaling: the NIC hashes each flow to one of several RX queues, each with its own interrupt and NAPI, so several CPUs share the load.' },
    ],
    lab: { id: 'm13-rxpath', props: { kind: 'tcp' }, caption: 'Step a TCP segment from the wire to recv(). Watch the **context** bar change from hardware to hard IRQ to softirq, stay in softirq all the way up to TCP, and only reach process context at the very end. Switch to UDP, ARP and "forward" to see where the paths split.' },
    program: { note: 'A MODEL of NAPI polling in plain C (no kernel code), small enough to step line by line: two RX queues, weight 4 and budget 10 instead of 64 and 300. Watch ring[], scheduled[] and budget change; notice queue 1 completes early and re-enables its IRQ, while queue 0 uses its full weight and stays scheduled until the budget runs out.', code: `#include <stdio.h>

// A user-space MODEL of NAPI polling, not kernel code.
// Linux 7.0 defaults: weight 64 per NAPI instance (NAPI_POLL_WEIGHT) and a
// budget of 300 packets per NET_RX softirq run (net.core.netdev_budget).
// Scaled down here so every step can be traced: weight 4, budget 10.
#define WEIGHT 4
#define BUDGET 10

int ring[2] = {14, 3};       // packets waiting in the RX rings of two queues
int scheduled[2] = {0, 0};   // NAPI_STATE_SCHED: is this queue on the poll list?
int irq_on[2] = {1, 1};      // is this queue's RX interrupt enabled?

// the driver's poll function: handle at most \`weight\` packets, return the count
int driver_poll(int q, int weight) {
    int done = 0;
    while (done < weight && ring[q] > 0) {
        ring[q]--;               // read a descriptor, build an skb, pass it up
        done++;
    }
    if (done < weight) {         // the ring ran dry before the weight was used:
        scheduled[q] = 0;        //   napi_complete_done(): leave the poll list
        irq_on[q] = 1;           //   and re-enable the device interrupt
    }
    return done;                 // done == weight means "call me again"
}

int main(void) {
    // hard IRQ handler of each queue: mask its interrupt, then napi_schedule()
    for (int q = 0; q < 2; q++) {
        irq_on[q] = 0;
        scheduled[q] = 1;
    }
    int budget = BUDGET, round = 0;
    // net_rx_action(): poll the scheduled queues in turn until none is left
    // or the budget is used up
    while ((scheduled[0] || scheduled[1]) && budget > 0) {
        round++;
        for (int q = 0; q < 2 && budget > 0; q++) {
            if (!scheduled[q]) continue;
            int work = driver_poll(q, WEIGHT);
            budget -= work;
            printf("round %d: queue %d did %d, ring has %d left, %s\\n", round, q, work,
                   ring[q], scheduled[q] ? "still scheduled" : "complete, IRQ re-enabled");
        }
    }
    if (scheduled[0] || scheduled[1])
        printf("budget used up (left %d): time_squeeze++, raise NET_RX_SOFTIRQ again\\n", budget);
    printf("queue 0: %d waiting, irq %s\\n", ring[0], irq_on[0] ? "on" : "off");
    printf("queue 1: %d waiting, irq %s\\n", ring[1], irq_on[1] ? "on" : "off");
    return 0;
}
` },
    internals: [
      '**Declarations.** The relevant declarations (Linux 7.0 `include/linux/netdevice.h`, not runnable here; the struct is 496 bytes per BTF):\n```\nstruct napi_struct {\n\tunsigned long\t\tstate;\n\tstruct list_head\tpoll_list;\n\tint\t\t\tweight;\n\tu32\t\t\tdefer_hard_irqs_count;\n\tint\t\t\t(*poll)(struct napi_struct *, int);\n\t…\n\tstruct net_device\t*dev;\n\tstruct sk_buff\t\t*skb;\n\tstruct gro_node\t\tgro;\n\tstruct hrtimer\t\ttimer;\n\tstruct task_struct\t*thread;\n\t…\n\tu32\t\t\tnapi_id;\n\t…\n};\n\n#define NAPI_POLL_WEIGHT 64\n\nstatic inline bool napi_schedule(struct napi_struct *n)\n{\n\tif (napi_schedule_prep(n)) {\n\t\t__napi_schedule(n);\n\t\treturn true;\n\t}\n\n\treturn false;\n}\n\nbool napi_complete_done(struct napi_struct *n, int work_done);\n```',
      '**Driver contract.** A driver\'s side of the contract, in outline (a sketch with made-up helper names such as `clean_rx` and `mask_queue_irq`, not runnable here):\n```\n/* setup */\nnetif_napi_add(dev, &q->napi, my_poll);\nnapi_enable(&q->napi);\n\n/* hard IRQ handler */\nmask_queue_irq(q);\nnapi_schedule_irqoff(&q->napi);\nreturn IRQ_HANDLED;\n\n/* poll function */\nint my_poll(struct napi_struct *napi, int budget)\n{\n\tint done = clean_rx(q, budget);\n\n\tif (done < budget && napi_complete_done(napi, done))\n\t\tunmask_queue_irq(q);\n\treturn done;\n}\n```\nThe core warns if a poll function returns more than its budget.',
      '**Run the softirq.** `net_rx_action()` loops over `softnet_data.poll_list` for this CPU. For each napi it calls `poll(napi, weight)`. If the return equals the weight, the napi is moved to the tail of the list (round-robin between queues). It stops when the list is empty, when the packet budget (net.core.netdev_budget = 300) reaches zero, or when netdev_budget_usecs (2000) have passed. In the last two cases it increments `sd->time_squeeze` and raises NET_RX_SOFTIRQ again, so the work resumes later.',
      '**Spread the load.** Packets of one queue go to one CPU, so to use many CPUs the NIC spreads flows over queues (RSS). For devices with one queue, software can do the same: **RPS** hashes packets to other CPUs\' backlogs, and **RFS** steers them to the CPU where the consuming thread runs. Devices without NAPI (loopback, and veth without GRO/XDP) call `netif_rx()`. It queues the skb on the per-CPU **backlog** (`input_pkt_queue`, limit `net.core.netdev_max_backlog`, 1000 on the course machine); the backlog has its own napi_struct, polled by `process_backlog()`.',
      '**Variations.** **Threaded NAPI** (`echo 1 > /sys/class/net/<dev>/threaded`) runs poll functions in a kernel thread per napi instead of softirq, which the scheduler can place and prioritise. **Busy polling** (`SO_BUSY_POLL`) lets a thread waiting in recv() call the poll function itself, for lower latency. **XDP** runs an eBPF program inside the poll function on the raw buffer, before any skb exists.',
    ],
    experiments: [
      'In the program, change BUDGET to 20 and predict the rounds before running. Does queue 0 finish, and is "budget used up" still printed?',
      'Change ring[1] to 4 (exactly the weight). Queue 1 now returns done == weight. Does it complete in round 1? Why does the real kernel poll it once more before completing?',
      'Set WEIGHT to 64 and BUDGET to 300 (the real defaults) and ring[0] to 1000. How many rounds does it take before the budget stops it?',
      'In the lab, switch between TCP and "forward" and note the last stage that runs in softirq context in each case.',
    ],
    debug: {
      brief: 'A driver\'s poll function is given a weight of 4 but returns 5 each time, and the core prints a warning. In the kernel the warning names the function: "NAPI poll function ... returned 5, exceeding its budget of 4".',
      code: `#include <stdio.h>

// MODEL of a NAPI poll function (see the lesson program). The core passes a
// weight of 4: the poll function must never process more than that.
#define WEIGHT 4

int ring = 10;               // packets waiting in the RX ring
int scheduled = 1;

int driver_poll(int weight) {
    int done = 0;
    while (done <= weight && ring > 0) {
        ring--;
        done++;
    }
    if (done < weight) scheduled = 0;   // napi_complete_done()
    return done;
}

int main(void) {
    int round = 0;
    while (scheduled) {
        round++;
        int work = driver_poll(WEIGHT);
        printf("poll %d: did %d (weight %d), %d left\\n", round, work, WEIGHT, ring);
        if (work > WEIGHT) printf("  WARNING: poll returned more than its weight\\n");
    }
    return 0;
}
`,
      hint: 'How many times does the while loop run when done starts at 0 and the condition is done <= weight?',
      rootCause: 'The loop condition `done <= weight` admits one packet too many (0..4 is five iterations). Returning more than the budget breaks the core\'s accounting and fairness, and a poll that uses its full budget must not complete, so the state machine gets confused.',
      fix: 'Use `done < weight`. A poll function must never process more than its budget.',
    },
    quiz: [
      { q: 'In NAPI, what does the hard interrupt handler do?', options: ['Processes all packets in the ring', 'Masks the queue interrupt and schedules NAPI (raising NET_RX_SOFTIRQ)', 'Copies packets to the socket', 'Calls ip_rcv'], answer: 1, explain: 'It does the minimum and leaves the work to the poll function in softirq context.' },
      { q: 'A poll function is called with budget 64 and finds 20 packets. What should it do?', options: ['Return 64', 'Process 20, call napi_complete_done, re-enable the IRQ, return 20', 'Keep polling until 64 arrive', 'Return 0'], answer: 1, explain: 'It finished early, so it leaves polling mode and goes back to interrupts.' },
      { q: 'In the model, queue 0 had 14 packets, weight 4, budget 10. How many packets does it process in this softirq run?', options: ['4', '8', '10', '14'], answer: 1, explain: 'Round 1: 4 (queue 1 takes 3, budget 3 left). Round 2: queue 0 is polled with its weight of 4 and takes 4, budget -1. Total 8; 6 remain for the next run.' },
      { q: 'Where are TCP segments processed for a NAPI driver: which execution context?', options: ['Hard IRQ', 'Softirq (or a NAPI kernel thread with threaded NAPI)', 'The recv() system call', 'A workqueue'], answer: 1, explain: 'Everything from the poll function up to tcp_v4_rcv runs in the NET_RX softirq; only the copy to user memory runs in recv().' },
    ],
    practical: { task: 'What is the default NAPI weight in Linux 7.0 (the value of NAPI_POLL_WEIGHT)?', accept: ['64'], hint: 'It is also the value of net.core.dev_weight on the course machine.', explain: '`#define NAPI_POLL_WEIGHT 64`. A poll function may process at most this many packets per call.' },
    revisitedIn: ['m13-softirq', 'm13-offload'],
  }),

  /* ------------------------------------------------------------------ 7 */
  L({
    id: 'm13-tx', title: 'The packet transmit path',
    summary: 'From send() to the wire: TCP and IP build headers, the neighbour layer adds Ethernet, dev_queue_xmit picks a queue and runs the qdisc, and the driver places the skb on its TX ring. **When the ring is full, the driver stops the queue.**',
    prerequisites: ['m13-skbops', 'm13-netdev', 'm7-queue'],
    intro: [
      'Transmit starts in the sender\'s own system call. `send()` enters the kernel, and `tcp_sendmsg()` copies the bytes from user memory into skbs allocated with enough headroom for every header below. TCP decides how much it may send now (congestion window, receiver window) and pushes a TCP header onto each skb. `ip_queue_xmit()` pushes the IPv4 header and runs the netfilter OUTPUT and POSTROUTING hooks. The neighbour layer pushes the Ethernet header with the next hop\'s MAC address.',
      'Then `dev_queue_xmit(skb)` hands the packet to the device layer. It picks one of the device\'s hardware queues, a **TX queue**, and looks at that queue\'s **qdisc** (queueing discipline, lesson 13). For a real NIC the default on the course machine is fq_codel: the skb is enqueued, then `qdisc_run()` dequeues packets and passes them to the driver as long as the driver\'s queue is running. Virtual devices such as lo and veth use `noqueue`, so the skb goes straight to the driver.',
      'The driver\'s `ndo_start_xmit()` maps the skb\'s memory for DMA, writes one or more descriptors into its **TX descriptor ring**, and writes a NIC register, the **doorbell**, to say "new descriptors are ready". It returns NETDEV_TX_OK at once: the packet has not been sent yet, and the NIC will read it by DMA in its own time. Later the NIC reports **TX completion** (an interrupt, handled in NAPI), and the driver frees the skb and the descriptor. Large sends are handled once. TCP builds super-packets of up to 64 KB with `gso_size` set to the MSS. Just before the driver, `validate_xmit_skb()` checks the device features: a NIC with **TSO** receives the big skb and cuts it in hardware; otherwise the core segments it in software (GSO). Lesson 16 covers this.',
      'The ring is finite. A well-behaved driver checks after every packet whether there is room for one more maximum-sized packet; if not, it calls `netif_stop_queue()`. The core then stops dequeuing from the qdisc, so packets wait in the qdisc, where they can be scheduled fairly, instead of being refused by the driver. When completions free enough slots, the driver calls `netif_wake_queue()`, which schedules the **NET_TX softirq** to run the qdisc again. **This back-pressure is the heart of the transmit path.** **BQL** (Byte Queue Limits) sharpens it by capping the bytes in the ring, so the queue builds in the qdisc instead.',
    ],
    terms: [
      { term: '`dev_queue_xmit()`', meaning: 'Entry to the device layer for transmit: choose a TX queue, run the qdisc or call the driver directly.' },
      { term: 'TX queue', meaning: 'One of a device\'s hardware transmit queues (struct netdev_queue). Multi-queue NICs have one per CPU or more.' },
      { term: 'qdisc', meaning: 'Queueing discipline: the software queue and scheduling policy in front of a TX queue.' },
      { term: 'TX descriptor ring', meaning: 'Circular array of descriptors pointing at packets for the NIC to send.' },
      { term: 'Doorbell', meaning: 'A NIC register the driver writes to announce new descriptors.' },
      { term: '`netif_stop_queue()` / `netif_wake_queue()`', meaning: 'Tell the core to stop / resume handing packets to this TX queue.' },
      { term: 'TX completion', meaning: 'The NIC\'s report that descriptors were sent. The driver then frees the skbs.' },
      { term: 'NET_TX softirq', meaning: 'Softirq that runs qdiscs scheduled by netif_wake_queue (net_tx_action) and frees completed skbs.' },
      { term: 'BQL', meaning: 'Byte Queue Limits: caps the bytes queued in a driver ring so the queue builds in the qdisc instead.' },
    ],
    lab: { id: 'm13-txpath', caption: 'Step a TCP send down to the wire. Then turn on **TX ring full** and see the packet wait in the qdisc until a completion wakes the queue (and notice the driver is now called from the NET_TX softirq). Try **noqueue** to see a virtual device with no queue at all, and turn TSO off to see software GSO appear.' },
    program: { note: 'A MODEL of qdisc → driver → ring with back-pressure, in plain C. Seven packets are queued; the 4-slot ring fills and the queue stops; each TX completion frees slots and wakes the queue. Follow q_head, ring_used and stopped in the variables view. In the kernel, the wake schedules NET_TX_SOFTIRQ rather than calling qdisc_run directly.', code: `#include <stdio.h>

// A user-space MODEL of the transmit path below dev_queue_xmit(), not kernel code:
// a qdisc FIFO feeds a driver whose TX descriptor ring has 4 slots.
// When the ring fills, the driver stops the queue (netif_stop_queue); the
// TX-completion interrupt frees slots and wakes it (netif_wake_queue).
#define RING 4
#define NPKT 7

int qdisc[NPKT];             // packet ids waiting in the qdisc
int q_head = 0, q_tail = 0;
int ring_used = 0;           // descriptors owned by the NIC
int stopped = 0;             // __QUEUE_STATE_DRV_XOFF

// ndo_start_xmit: put the packet in the ring; stop the queue if it is now full
int driver_xmit(int id) {
    ring_used++;
    printf("  xmit packet %d -> ring slot, ring %d/%d\\n", id, ring_used, RING);
    if (ring_used == RING) {
        stopped = 1;
        printf("  ring full: netif_stop_queue()\\n");
    }
    return 0;                // NETDEV_TX_OK
}

// qdisc_run(): dequeue and transmit while there are packets and the queue runs
void qdisc_run(void) {
    while (q_head < q_tail && !stopped) {
        driver_xmit(qdisc[q_head]);
        q_head++;
    }
    printf("  qdisc backlog: %d packet(s)\\n", q_tail - q_head);
}

// TX completion interrupt: the NIC finished sending \`n\` packets
void tx_complete(int n) {
    ring_used -= n;
    printf("TX completion: %d sent and freed, ring %d/%d\\n", n, ring_used, RING);
    if (stopped && ring_used < RING) {
        stopped = 0;
        printf("  netif_wake_queue()\\n");
        qdisc_run();
    }
}

int main(void) {
    // a socket sends 7 packets quickly: each dev_queue_xmit() enqueues to the qdisc
    for (int id = 1; id <= NPKT; id++) qdisc[q_tail++] = id;
    printf("dev_queue_xmit x%d, then qdisc_run:\\n", NPKT);
    qdisc_run();
    tx_complete(2);
    tx_complete(4);
    tx_complete(1);
    return 0;
}
` },
    internals: [
      '**Call chain.** In Linux 7.0: `__dev_queue_xmit()` → `netdev_core_pick_tx()` (queue by flow hash, XPS map or ndo_select_queue) → if the queue has a real qdisc, `__dev_xmit_skb()` → `q->enqueue()` then `__qdisc_run()` → `qdisc_restart()` → `sch_direct_xmit()` → `dev_hard_start_xmit()` → `xmit_one()` → `netdev_start_xmit()` → `ops->ndo_start_xmit(skb, dev)`. For noqueue devices `__dev_queue_xmit()` calls `dev_hard_start_xmit()` directly.',
      '**Ownership.** Once enqueued, the skb belongs to the qdisc. Once ndo_start_xmit returns NETDEV_TX_OK, it belongs to the driver. If the driver returns NETDEV_TX_BUSY, the core requeues the skb at the head of the qdisc (`dev_requeue_skb`) and reschedules. A noqueue device whose driver queue is stopped cannot hold the packet, so it is dropped (the kernel logs "Virtual device ... asks to queue packet!").',
      '**Stop and wake.** The stop/wake pattern in a driver (a sketch: `ring_free` and `WAKE_THRESHOLD` are made-up names; not runnable here):\n```\n/* in ndo_start_xmit, after filling descriptors */\nif (ring_free(q) < MAX_SKB_FRAGS + 2)\n\tnetif_tx_stop_queue(txq);\n\n/* in the TX completion handler, after freeing */\nif (netif_tx_queue_stopped(txq) && ring_free(q) > WAKE_THRESHOLD)\n\tnetif_tx_wake_queue(txq);\n```\nThe thresholds leave room for a maximally fragmented skb so a running queue never sees a full ring.',
      '**Complete.** TX completions are usually processed inside the same NAPI poll as RX: the driver\'s poll cleans the TX ring first. Freed skbs go through `napi_consume_skb()`, which batches frees. The NET_TX softirq (`net_tx_action()`) runs qdiscs that were rescheduled (`softnet_data.output_queue`) and frees skbs queued on `completion_queue` by `dev_kfree_skb_irq()`.',
      '**Limit bytes.** BQL (`/sys/class/net/<dev>/queues/tx-0/byte_queue_limits/`) measures how many bytes the NIC completes per interrupt and limits the bytes in the ring to about that. Without it a deep ring hides queueing from the qdisc, and fq_codel cannot control latency.',
      '**Lock.** Each TX queue has `_xmit_lock`, taken around ndo_start_xmit (`HARD_TX_LOCK`), so one queue is fed by one CPU at a time. The qdisc has its own lock, and a "running" bit ensures only one CPU dequeues from a qdisc at once while others just enqueue. Devices marked `LLTX` (lockless, such as veth) skip the xmit lock.',
    ],
    experiments: [
      'In the program, change RING to 8 and predict whether the queue is ever stopped.',
      'Change the completions to `tx_complete(1); tx_complete(1); tx_complete(5);` and trace when packets 5, 6 and 7 enter the ring.',
      'Add a counter of how long (in completions) each packet waited in the qdisc. This waiting time is the queueing delay that fq_codel manages.',
      'In the lab, compare the context of the ndo_start_xmit stage with the ring full and with it not full.',
    ],
    debug: {
      brief: 'A driver never stops its queue; it only checks for a full ring inside ndo_start_xmit and returns NETDEV_TX_BUSY. The core keeps retrying the same packet, and the CPU spins.',
      code: `#include <stdio.h>

// MODEL of a driver's ndo_start_xmit with a 4-slot TX ring (see the lesson program).
// This driver never calls netif_stop_queue(); it only checks for a full ring.
#define RING 4
#define NETDEV_TX_OK   0x00
#define NETDEV_TX_BUSY 0x10

int ring_used = 0;
int stopped = 0;

int driver_xmit(int id) {
    if (ring_used == RING) {
        printf("  packet %d: ring full, return NETDEV_TX_BUSY\\n", id);
        return NETDEV_TX_BUSY;
    }
    ring_used++;
    printf("  packet %d -> ring %d/%d\\n", id, ring_used, RING);
    return NETDEV_TX_OK;
}

int main(void) {
    int next = 1, busy = 0, calls = 0;
    // qdisc_run(): keep sending while the queue is not stopped; a BUSY packet is requeued
    while (next <= 6 && !stopped && calls < 10) {
        calls++;
        if (driver_xmit(next) == NETDEV_TX_BUSY) busy++;   // same packet is tried again
        else next++;
    }
    printf("%d calls into the driver, %d returned BUSY, %d packets in the ring\\n", calls, busy, ring_used);
    return 0;
}
`,
      hint: 'Who should notice the ring is full: the core before calling, or the driver after the call that filled it?',
      rootCause: 'The driver lets the core call it with a full ring. Each call returns BUSY and the core requeues the packet and tries again, burning CPU (in the kernel the retry happens via the NET_TX softirq). Many drivers print "BUG! Tx Ring full when queue awake!" for this case.',
      fix: 'After placing a packet, if the ring cannot take another maximum-size packet, call `netif_stop_queue()`; in the completion path, wake the queue when space returns. Then NETDEV_TX_BUSY should never happen.',
    },
    quiz: [
      { q: 'ndo_start_xmit returned NETDEV_TX_OK. Has the packet been sent?', options: ['Yes, it is on the wire', 'Not necessarily: it is in the TX ring and the NIC will DMA it later', 'No, it was dropped', 'It is back in the qdisc'], answer: 1, explain: 'The driver only queued descriptors and rang the doorbell. Completion comes later.' },
      { q: 'The driver called netif_stop_queue(). What happens to new packets for that queue?', options: ['They are dropped', 'They wait in the qdisc until the queue is woken', 'They go to another device', 'The driver gets them anyway'], answer: 1, explain: 'The qdisc stops dequeuing, so packets accumulate there (up to its limit).' },
      { q: 'Which qdisc did the course machine show on lo and on docker0?', options: ['fq_codel', 'pfifo_fast', 'noqueue', 'mq'], answer: 2, explain: '`tc qdisc show` printed `qdisc noqueue 0: dev lo root refcnt 2` (and the same for docker0 and every veth).' },
      { q: 'After netif_wake_queue(), how does the waiting packet reach the driver in the kernel?', options: ['The completion IRQ calls ndo_start_xmit itself', 'The qdisc is scheduled and NET_TX_SOFTIRQ runs it, which calls the driver', 'The socket resends it', 'A timer fires'], answer: 1, explain: '__netif_schedule() adds the qdisc to softnet_data.output_queue and raises NET_TX_SOFTIRQ; net_tx_action() runs qdisc_run().' },
    ],
    practical: { task: 'Which function does a driver call when its TX ring is (nearly) full, so the core stops handing it packets?', accept: ['netif_stop_queue', 'netif_stop_queue()', 'netif_tx_stop_queue', 'netif_tx_stop_queue()'], hint: 'netif_..._queue: the opposite of wake.', explain: '`netif_stop_queue(dev)` (or `netif_tx_stop_queue(txq)` for one queue of a multi-queue device). `netif_wake_queue` resumes it.' },
    revisitedIn: ['m13-qdisc', 'm13-offload'],
  }),

  /* ------------------------------------------------------------------ 8 */
  L({
    id: 'm13-softirq', title: 'Network softirqs: NET_RX, NET_TX and ksoftirqd',
    summary: 'What a softirq is, why networking does most of its work in the NET_RX and NET_TX softirqs, how to watch them in /proc/softirqs and /proc/net/softnet_stat, and when the work moves to ksoftirqd.',
    prerequisites: ['m13-napi', 'm13-tx'],
    intro: [
      'A hard interrupt must be short. While it runs, that interrupt line is blocked and the interrupted code waits. But processing a packet through IP and TCP takes microseconds. So Linux splits the work, like a receptionist who signs for a parcel and leaves the unpacking for later. The hard IRQ does the urgent part and **raises a softirq**. The **softirq** handler does the rest a moment later, with interrupts enabled again. This deferred part is called a **bottom half**. **Softirqs cannot sleep, and they run on the CPU that raised them.**',
      'There are exactly ten softirq types, in a fixed priority order. Linux 7.0 lists them in `include/linux/interrupt.h`: `HI_SOFTIRQ`, `TIMER_SOFTIRQ`, `NET_TX_SOFTIRQ`, `NET_RX_SOFTIRQ`, `BLOCK_SOFTIRQ`, `IRQ_POLL_SOFTIRQ`, `TASKLET_SOFTIRQ`, `SCHED_SOFTIRQ`, `HRTIMER_SOFTIRQ`, `RCU_SOFTIRQ`. Two belong to networking. **NET_RX** (NET_RX_SOFTIRQ) runs `net_rx_action()`: NAPI polling, lesson 6. **NET_TX** (NET_TX_SOFTIRQ) runs `net_tx_action()`: restarting stopped qdiscs and freeing transmitted skbs, lesson 7.',
      'Raising a softirq just sets a bit in a per-CPU pending mask. Pending softirqs run when the hard IRQ returns (`irq_exit()`), when code re-enables bottom halves with `local_bh_enable()`, or in the per-CPU kernel thread **ksoftirqd/N**. If softirqs keep re-raising themselves (a flood of packets), the kernel stops running them on interrupt exit after a time and restart limit and hands them to ksoftirqd. The scheduler treats that thread like any other, which keeps user programs from starving, at the cost of some latency.',
      'You can watch all of this. `/proc/softirqs` has one row per softirq type and one column per CPU, counting how often each ran. `/proc/net/softnet_stat` has one line per CPU with hexadecimal counters from the per-CPU struct softnet_data: the first is packets processed, the second packets dropped because the backlog was full, the third `time_squeeze`. The program reads both, sends 100 UDP datagrams to itself over loopback, and reads them again. On the course machine it printed `after:  NET_RX softirqs +100, NET_TX softirqs +0` and `softnet processed +100, dropped +0, time_squeeze +0` (another run showed +102 and +101: other traffic on the machine counts too). Loopback transmit calls `netif_rx()` for every packet, which queues it on the CPU\'s backlog and raises NET_RX. NET_TX did not move: lo uses noqueue, so there is never a stopped qdisc to restart.',
    ],
    terms: [
      { term: 'Softirq', meaning: 'A deferred-work mechanism: a fixed set of handlers that run soon after a hard IRQ, with interrupts enabled, on the same CPU. They must not sleep.' },
      { term: 'Bottom half', meaning: 'General name for deferred interrupt work (softirqs, tasklets). `local_bh_disable()` blocks softirqs on this CPU.' },
      { term: 'NET_RX_SOFTIRQ', meaning: 'Runs net_rx_action(): polls NAPI instances and the backlog.' },
      { term: 'NET_TX_SOFTIRQ', meaning: 'Runs net_tx_action(): reruns qdiscs whose queue was woken and frees completed skbs.' },
      { term: 'ksoftirqd/N', meaning: 'Per-CPU kernel thread that runs pending softirqs when there are too many to run on interrupt exit.' },
      { term: 'struct softnet_data', meaning: 'Per-CPU networking state: NAPI poll list, backlog queue, qdisc output queue, completion queue, counters.' },
      { term: '`/proc/net/softnet_stat`', meaning: 'One hex line per CPU: processed, dropped, time_squeeze, then more counters.' },
      { term: '`netif_rx()`', meaning: 'Queues an skb on this CPU\'s backlog and raises NET_RX (used by non-NAPI devices such as loopback).' },
    ],
    lab: { id: 'm13-rxpath', props: { kind: 'udp' }, caption: 'Step a UDP datagram and watch the context bar: the **hard IRQ** stage is a single short step, then everything until the socket runs in the **softirq**. That softirq is what /proc/softirqs counts in its NET_RX row.' },
    program: { realOnly: true, note: 'A REAL program, not a model: it reads /proc/softirqs and /proc/net/softnet_stat, sends 100 UDP datagrams over loopback (the sandbox allows loopback), and prints how much each counter moved. Your numbers will differ from the course machine (other traffic, other CPUs), but NET_RX should move by about 100.', code: `// REAL program (not a model): read the kernel's networking softirq counters,
// send 100 UDP datagrams to ourselves over loopback, and read them again.
// Loopback transmit calls netif_rx(), which queues each packet on this CPU's
// backlog and raises NET_RX_SOFTIRQ: the counters move.
#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>
#include <sys/socket.h>

// sum one row ("NET_RX:" or "NET_TX:") of /proc/softirqs over all CPUs
static unsigned long long softirq_sum(const char *row) {
    FILE *f = fopen("/proc/softirqs", "r");
    if (!f) return 0;
    char line[4096];
    unsigned long long sum = 0;
    while (fgets(line, sizeof line, f)) {
        char *p = strstr(line, row);
        if (!p) continue;
        p += strlen(row);
        unsigned long long v; int used;
        while (sscanf(p, "%llu%n", &v, &used) == 1) { sum += v; p += used; }
    }
    fclose(f);
    return sum;
}

// /proc/net/softnet_stat: one line per CPU, hex columns; column 1 = packets
// processed, 2 = dropped (backlog full), 3 = time_squeeze (budget ran out)
static void softnet(unsigned long long t[3]) {
    t[0] = t[1] = t[2] = 0;
    FILE *f = fopen("/proc/net/softnet_stat", "r");
    if (!f) return;
    unsigned int a, b, c;
    char rest[256];
    while (fscanf(f, "%x %x %x", &a, &b, &c) == 3) {
        t[0] += a; t[1] += b; t[2] += c;
        if (!fgets(rest, sizeof rest, f)) break;     // skip the other columns
    }
    fclose(f);
}

int main(void) {
    unsigned long long rx0 = softirq_sum("NET_RX:"), tx0 = softirq_sum("NET_TX:"), s0[3], s1[3];
    softnet(s0);
    printf("before: NET_RX softirqs %llu, NET_TX softirqs %llu\\n", rx0, tx0);
    printf("        softnet processed %llu, dropped %llu, time_squeeze %llu\\n", s0[0], s0[1], s0[2]);

    int rx = socket(AF_INET, SOCK_DGRAM, 0), tx = socket(AF_INET, SOCK_DGRAM, 0);
    struct sockaddr_in a = { .sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    socklen_t al = sizeof a;
    if (rx < 0 || tx < 0 || bind(rx, (struct sockaddr *)&a, sizeof a) < 0 ||
        getsockname(rx, (struct sockaddr *)&a, &al) < 0) { perror("socket setup"); return 0; }
    int sent = 0;
    for (int i = 0; i < 100; i++)
        if (sendto(tx, "x", 1, 0, (struct sockaddr *)&a, sizeof a) == 1) sent++;
    printf("sent %d UDP datagrams to 127.0.0.1:%u\\n", sent, ntohs(a.sin_port));

    unsigned long long rx1 = softirq_sum("NET_RX:"), tx1 = softirq_sum("NET_TX:");
    softnet(s1);
    printf("after:  NET_RX softirqs +%llu, NET_TX softirqs +%llu\\n", rx1 - rx0, tx1 - tx0);
    printf("        softnet processed +%llu, dropped +%llu, time_squeeze +%llu\\n",
           s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2]);
    close(rx); close(tx);
    return 0;
}
` },
    internals: [
      '**The list.** The 7.0 enum (`include/linux/interrupt.h`, not runnable here):\n```\nenum\n{\n\tHI_SOFTIRQ=0,\n\tTIMER_SOFTIRQ,\n\tNET_TX_SOFTIRQ,\n\tNET_RX_SOFTIRQ,\n\tBLOCK_SOFTIRQ,\n\tIRQ_POLL_SOFTIRQ,\n\tTASKLET_SOFTIRQ,\n\tSCHED_SOFTIRQ,\n\tHRTIMER_SOFTIRQ,\n\tRCU_SOFTIRQ,    /* Preferable RCU should always be the last softirq */\n\n\tNR_SOFTIRQS\n};\n```\n`/proc/softirqs` on the course machine lists the same ten rows (HI, TIMER, NET_TX, NET_RX, BLOCK, IRQ_POLL, TASKLET, SCHED, HRTIMER, RCU). Handlers are registered with `open_softirq(NET_RX_SOFTIRQ, net_rx_action)` in `net_dev_init()`.',
      '**Run.** `__do_softirq()` runs every pending handler, then checks again. It restarts at most a fixed number of times (MAX_SOFTIRQ_RESTART, 10) and for at most about 2 ms (MAX_SOFTIRQ_TIME) before waking ksoftirqd. On PREEMPT_RT kernels softirqs always run in threads.',
      '**Per-CPU state.** Each CPU\'s softnet_data (1088 bytes on the course machine, per BTF) contains `poll_list` (scheduled napi_structs), `input_pkt_queue` and the `backlog` napi used by netif_rx and RPS, `output_queue` (qdiscs waiting for NET_TX), `completion_queue` (skbs to free), and counters `processed`, `time_squeeze` and drop counts that feed softnet_stat.',
      '**Read the counters.** Columns of softnet_stat beyond the first three include received_rps (packets steered here by RPS), flow_limit_count, backlog length and the CPU index. The format has grown over versions, so parse by position and treat it as hex (`%x`), as the program does.',
      '**Lock against softirqs.** Code that shares data with softirq handlers from process context must block them. `spin_lock_bh()` takes a spinlock and disables softirqs on this CPU. Otherwise the softirq could interrupt the lock holder on the same CPU and deadlock trying to take the same lock.',
      '**Diagnose.** When `ksoftirqd/N` shows high CPU in top during a flood, packet processing has moved there. Tools: `mpstat -P ALL` (the %soft column), `perf top` (net_rx_action and driver poll functions), and the time_squeeze column. If time_squeeze rises steadily, increase `net.core.netdev_budget` or spread the load with RSS/RPS.',
    ],
    experiments: [
      'Change the loop to send 2000 datagrams and check whether `dropped` moves. The backlog holds netdev_max_backlog = 1000 packets per CPU, and the receiver socket buffer may fill first: compare with `netstat -su` RcvbufErrors.',
      'Print the per-CPU NET_RX values before and after instead of the sum, and find which CPU did the work.',
      'Send to a port with no socket bound (close rx first). The softirq still runs, and ICMP port unreachable messages are generated. Does NET_RX move more than 100?',
    ],
    debug: {
      brief: 'This program sums the "packets processed" column of /proc/net/softnet_stat, using four lines captured on the course machine. It reports cpu2 processed only 12 packets and every time_squeeze is 0, although the file clearly shows 0x16 and 0x18.',
      code: `// Sum the "packets processed" column of /proc/net/softnet_stat. The four lines
// were captured on a Linux 7.0 machine (first 3 columns of the first 4 CPUs).
#include <stdio.h>

static const char *captured[] = {
    "013396aa 00000000 00000014",
    "01234cf6 00000000 00000015",
    "012a6f1f 00000000 00000016",
    "015f0000 00000000 00000018",
};

int main(void) {
    unsigned long total = 0, squeeze = 0;
    for (int cpu = 0; cpu < 4; cpu++) {
        unsigned int processed = 0, dropped = 0, ts = 0;
        sscanf(captured[cpu], "%u %u %u", &processed, &dropped, &ts);
        printf("cpu%d: processed %u, dropped %u, time_squeeze %u\\n", cpu, processed, dropped, ts);
        total += processed; squeeze += ts;
    }
    printf("total processed %lu, total time_squeeze %lu\\n", total, squeeze);
    return 0;
}
`, realOnly: true,
      hint: 'Which base are the columns in? What does %u do when it meets the letter a?',
      rootCause: 'softnet_stat prints hexadecimal (013396aa). `%u` reads decimal digits: it reads 013396, stops at "a", and the next %u fails on "aa", so dropped and time_squeeze keep their initial 0. "012a6f1f" gives 12. Every value is wrong, silently.',
      fix: 'Parse with `%x` (`sscanf(line, "%x %x %x", &processed, &dropped, &ts)`) and check that sscanf returned 3.',
    },
    quiz: [
      { q: 'Which softirq runs NAPI poll functions?', options: ['NET_TX_SOFTIRQ', 'NET_RX_SOFTIRQ', 'TASKLET_SOFTIRQ', 'TIMER_SOFTIRQ'], answer: 1, explain: 'napi_schedule raises NET_RX_SOFTIRQ, whose handler net_rx_action polls the scheduled NAPI instances.' },
      { q: 'May a softirq handler call a function that sleeps (for example mutex_lock)?', options: ['Yes', 'No: softirqs run in atomic context', 'Only on CPU 0', 'Only NET_TX'], answer: 1, explain: 'Softirqs run without a process to put to sleep (except when executed by ksoftirqd, but the code cannot know that). They must not sleep.' },
      { q: 'The third column of /proc/net/softnet_stat keeps rising. What does it mean?', options: ['Packets dropped by the NIC', 'net_rx_action ran out of budget or time with work still pending (time_squeeze)', 'Interrupts lost', 'TCP retransmissions'], answer: 1, explain: 'Column 3 is time_squeeze.' },
      { q: 'When does softirq work move to the ksoftirqd/N thread?', options: ['Always', 'When softirqs keep being raised beyond the restart/time limit of one run', 'Only for NET_TX', 'Never on x86'], answer: 1, explain: '__do_softirq gives up after about 10 restarts or 2 ms and wakes ksoftirqd so normal threads are not starved.' },
    ],
    practical: { task: 'Which file shows, per CPU, how many times each softirq type has run? (full path)', accept: ['/proc/softirqs', 'proc/softirqs'], hint: 'It is in /proc and named after the mechanism.', explain: '`/proc/softirqs`: one row per softirq type (NET_RX, NET_TX …), one column per CPU.' },
  }),

  /* ------------------------------------------------------------------ 9 */
  L({
    id: 'm13-bridge', title: 'The Linux bridge and its forwarding database (FDB)',
    summary: 'A Linux bridge is a software Ethernet switch. Ports attach through an rx_handler, source MACs are learned into the FDB, destinations are looked up to forward, flood or filter, and entries age out.',
    prerequisites: ['m13-napi', 'm7-hash'],
    intro: [
      'A **Linux bridge** is a software Ethernet switch inside the kernel. You create one (`ip link add br0 type bridge`), then attach interfaces to it as **ports** (`ip link set eth1 master br0`). Frames that arrive on any port are switched to the other ports by destination MAC address, exactly as a hardware switch does. Containers use it all the time: Docker\'s `docker0` is a Linux bridge whose ports are the host ends of each container\'s veth pair.',
      'Attaching a port registers an **rx_handler** on that net_device: `br_handle_frame()`. From then on, `__netif_receive_skb_core()` gives every frame received on the port to the bridge instead of to IP. The port\'s own IP configuration is bypassed. The bridge device `br0` is the one that may have an address and talk to the host\'s stack.',
      'The bridge keeps a **forwarding database (FDB)**: a table of {MAC address, VLAN} → port. For each incoming frame it does three things. **Learn**: record that the frame\'s **source** MAC lives behind the ingress port, or refresh the entry\'s timestamp. This is **learning**. **Look up** the **destination** MAC. **Decide**: found on another port, forward there only. Found on the same port, drop it (**filtering**: the destination already saw it). Unknown, or broadcast/multicast, send a copy to every other port (**flooding**).',
      'Entries are not forever. A station may move or disappear, so each learned entry **ages out** if it is not refreshed for `ageing_time`, 300 seconds by default; this is **ageing**. Entries added by hand (`bridge fdb add`) or for the bridge\'s own addresses are **permanent**. On the course machine, `ip -d link show docker0` (iproute2-6.1.0) printed `bridge forward_delay 1500 hello_time 200 max_age 2000 ageing_time 30000 stp_state 0 ... vlan_filtering 0`. iproute2 prints these timers in hundredths of a second, so ageing_time is 300.00 s, and **STP** is off on docker0. A hardware switch ASIC has the same FDB, in SRAM. On switches running Linux (SONiC, or any switchdev driver), the kernel bridge or the switch\'s own software mirrors FDB entries to the ASIC, so forwarding happens in hardware at line rate and the kernel sees only the frames the ASIC sends to the CPU. The model program implements the learning and forwarding logic in user space.',
    ],
    terms: [
      { term: 'Bridge', meaning: 'A software L2 switch (net/bridge): a net_device with ports that forwards frames by MAC address.' },
      { term: 'Port', meaning: 'An interface enslaved to a bridge (`master br0`).' },
      { term: 'rx_handler', meaning: 'A per-device hook that receives every frame from that device before protocol delivery. The bridge, bonding and macvlan use it.' },
      { term: 'FDB', meaning: 'Forwarding database: {MAC, VLAN} → port entries, learned or static.' },
      { term: 'Learning', meaning: 'Recording the source MAC of each received frame against its ingress port.' },
      { term: 'Flooding', meaning: 'Sending a copy to every port except the ingress port (unknown unicast, broadcast, multicast).' },
      { term: 'Filtering', meaning: 'Dropping a frame whose destination is behind the port it arrived on.' },
      { term: 'Ageing', meaning: 'Removing learned entries not refreshed for ageing_time (300 s by default).' },
      { term: 'STP', meaning: 'Spanning Tree Protocol: blocks redundant ports to prevent loops (off on docker0: stp_state 0).' },
      { term: 'switchdev', meaning: 'Kernel framework that lets a switch ASIC driver offload bridge forwarding and FDB entries to hardware.' },
    ],
    program: { realOnly: true, note: 'A user-space MODEL of bridge learning, lookup and ageing with three ports and an 8-entry table (the kernel uses an rhashtable keyed by MAC and VLAN). Step through bridge_rx for each frame: learn the source first, then decide. Watch the fdb[] array fill and the entry for :aa move from port 1 to port 3.', code: `// A user-space MODEL of a Linux bridge's forwarding database (FDB). Not kernel code.
// net/bridge/br_input.c and br_fdb.c do the same three things per frame:
// learn the source MAC on the ingress port, look up the destination MAC,
// then forward to one port, flood to all others, or filter (drop).
// The kernel keeps the FDB in a hash table (rhashtable); a small array is enough here.
#include <stdio.h>
#include <string.h>

#define NPORTS 3
#define FDB_MAX 8
#define AGEING 300                   // seconds: the default ageing_time

struct fdb_entry { unsigned char mac[6]; int port; int updated; int used; };
struct fdb_entry fdb[FDB_MAX];

static void mac_str(const unsigned char *m, char *out) {
    sprintf(out, "%02x:%02x:%02x:%02x:%02x:%02x", m[0], m[1], m[2], m[3], m[4], m[5]);
}
static struct fdb_entry *fdb_find(const unsigned char *mac, int now) {
    for (int i = 0; i < FDB_MAX; i++)
        if (fdb[i].used && memcmp(fdb[i].mac, mac, 6) == 0) {
            if (now - fdb[i].updated > AGEING) { fdb[i].used = 0; return NULL; }  // expired
            return &fdb[i];
        }
    return NULL;
}
static void fdb_learn(const unsigned char *mac, int port, int now) {
    if (mac[0] & 1) return;          // never learn a multicast/broadcast source
    struct fdb_entry *e = fdb_find(mac, now);
    if (!e)
        for (int i = 0; i < FDB_MAX && !e; i++)
            if (!fdb[i].used) e = &fdb[i];
    if (!e) return;                  // table full: the frame is still forwarded
    if (e->used && e->port != port) printf("    station moved: port %d -> %d\\n", e->port, port);
    memcpy(e->mac, mac, 6);
    e->port = port; e->updated = now; e->used = 1;
}

static void bridge_rx(int in_port, const unsigned char *dst, const unsigned char *src, int now) {
    char d[18], s[18];
    mac_str(dst, d); mac_str(src, s);
    printf("t=%3d  port %d  %s -> %s\\n", now, in_port, s, d);
    fdb_learn(src, in_port, now);
    struct fdb_entry *e = (dst[0] & 1) ? NULL : fdb_find(dst, now);
    if (!e) {
        printf("    %s: flood to ports", (dst[0] & 1) ? "broadcast/multicast" : "unknown unicast");
        for (int p = 1; p <= NPORTS; p++) if (p != in_port) printf(" %d", p);
        printf("\\n");
    } else if (e->port == in_port) {
        printf("    destination is on the ingress port: filter (drop)\\n");
    } else {
        printf("    known: forward to port %d only\\n", e->port);
    }
}

int main(void) {
    const unsigned char A[6] = {0x02, 0, 0, 0, 0, 0xaa}, B[6] = {0x02, 0, 0, 0, 0, 0xbb},
                        C[6] = {0x02, 0, 0, 0, 0, 0xcc}, BC[6] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff};
    bridge_rx(1, BC, A, 0);          // A broadcasts (an ARP request): flood, learn A on port 1
    bridge_rx(2, A, B, 1);           // B answers A: A is known, learn B on port 2
    bridge_rx(1, B, A, 2);           // A -> B: both known now, no flooding
    bridge_rx(1, C, A, 3);           // C never sent anything: unknown unicast, flood
    bridge_rx(3, B, A, 4);           // A appears on port 3: the entry moves
    bridge_rx(2, A, B, 400);         // 396 s later: A's entry (updated at t=4) has aged out
    printf("FDB:\\n");
    for (int i = 0; i < FDB_MAX; i++)
        if (fdb[i].used) { char m[18]; mac_str(fdb[i].mac, m); printf("  %s port %d updated t=%d\\n", m, fdb[i].port, fdb[i].updated); }
    return 0;
}
` },
    internals: [
      '**Receive.** In `net/bridge/br_input.c` (Linux 7.0, outline, not runnable here), `br_handle_frame()` (the rx_handler) drops link-local control frames to the stack or STP. Then `br_handle_frame_finish()` learns with `br_fdb_update(br, p, eth_hdr(skb)->h_source, vid, flags)`, and for unicast looks up `dst = br_fdb_find_rcu(br, eth_hdr(skb)->h_dest, vid)`. If dst is local, the frame goes up the bridge device (`br_pass_frame_up`). If dst is another port, `br_forward()`; else `br_flood()`.',
      '**Store.** The FDB key is the pair {MAC address, VLAN id} (`struct net_bridge_fdb_key`), stored in an rhashtable: a resizable hash table that readers walk under RCU, without locks. With `vlan_filtering 1` each VLAN has its own address space, so the same MAC can be on different ports in different VLANs.',
      '**Age.** A periodic garbage-collection work item (`br_fdb_cleanup`) removes entries whose `updated` time is older than ageing_time. The `gc_timer` value in `ip -d link show docker0` shows when it next runs. Lookups also treat an expired entry as missing.',
      '**Inspect.** `bridge fdb show br docker0` (iproute2 6.1.0) on the course machine printed entries such as `b6:0c:74:1f:8a:4d dev docker0 vlan 1 master docker0 permanent` (the bridge\'s own MAC), `0a:bc:bf:24:0d:f6 dev veth1e5067f master docker0 permanent` (a port\'s own MAC) and many `33:33:...`/`01:00:5e:...` multicast entries marked `self permanent`. Learned entries of containers appear without "permanent" and disappear 300 s after their last frame.',
      '**Control flooding.** Per-port flags `flood` (unknown unicast), `mcast_flood` and `bcast_flood` (`bridge link set dev X flood off`) limit floods. `learning off` stops learning on a port (used for ports facing a VXLAN overlay that learn differently). Bridge netfilter (`br_netfilter`, `nf_call_iptables`) can send bridged IPv4 frames through iptables, which is why docker0 shows `nf_call_iptables 0`.',
      '**Offload.** With switchdev, `skb->offload_fwd_mark` tells the bridge that the hardware already forwarded this frame to the other ports in the same switch, so the software must not forward it again. The kernel only handles what the ASIC trapped to the CPU.',
    ],
    experiments: [
      'In the program, change AGEING to 600 and predict the output of the last frame.',
      'Add a frame from C (`bridge_rx(2, A, C, 401)`) and check where :cc is learned and whether the frame to A is flooded.',
      'Make FDB_MAX 2 and send frames from three stations. What happens when the table is full? (The kernel has a configurable limit too: `fdb_max_learned`.)',
      'On a Linux host with Docker, run `bridge fdb show br docker0 | grep -v permanent` while a container pings out, to see learned entries.',
    ],
    debug: {
      brief: 'A home-made switch built on the same idea never delivers anything between A and B: every frame is "filter (same port)".',
      code: `// MODEL of bridge learning (see the lesson program), in a home-made switch.
#include <stdio.h>
#include <string.h>

#define FDB_MAX 8
struct fdb_entry { unsigned char mac[6]; int port; int used; };
struct fdb_entry fdb[FDB_MAX];

static struct fdb_entry *fdb_find(const unsigned char *mac) {
    for (int i = 0; i < FDB_MAX; i++)
        if (fdb[i].used && memcmp(fdb[i].mac, mac, 6) == 0) return &fdb[i];
    return NULL;
}
static void fdb_learn(const unsigned char *mac, int port) {
    struct fdb_entry *e = fdb_find(mac);
    for (int i = 0; i < FDB_MAX && !e; i++) if (!fdb[i].used) e = &fdb[i];
    memcpy(e->mac, mac, 6); e->port = port; e->used = 1;
}
static void rx(int in_port, const unsigned char *dst, const unsigned char *src) {
    fdb_learn(dst, in_port);                            // remember where this MAC lives
    struct fdb_entry *e = (dst[0] & 1) ? NULL : fdb_find(dst);
    if (!e) printf("port %d: %02x -> %02x: flood\\n", in_port, src[5], dst[5]);
    else if (e->port == in_port) printf("port %d: %02x -> %02x: filter (same port)\\n", in_port, src[5], dst[5]);
    else printf("port %d: %02x -> %02x: forward to port %d\\n", in_port, src[5], dst[5], e->port);
}

int main(void) {
    const unsigned char A[6] = {2,0,0,0,0,0xaa}, B[6] = {2,0,0,0,0,0xbb};
    rx(1, B, A);     // A on port 1 sends to B (B on port 2, not yet known)
    rx(2, A, B);     // B replies
    rx(1, B, A);     // A sends again
    rx(2, A, B);
    return 0;
}
`, realOnly: true,
      hint: 'Which address of a frame tells the switch where a station is?',
      rootCause: 'It learns the **destination** MAC on the ingress port. After the first frame, B is recorded on port 1 (where A is), so A → B looks like "B is on my own port": filter. Then A is learned on port 2, and B → A is filtered too. A frame\'s destination says nothing about where that station is.',
      fix: 'Learn the source: `fdb_learn(src, in_port);`. Only the source address of a received frame proves which port a station is behind.',
    },
    quiz: [
      { q: 'A frame arrives on port 2 with an unknown unicast destination. What does the bridge do?', options: ['Drops it', 'Floods it to every port except port 2', 'Sends it back on port 2', 'Sends it to the CPU only'], answer: 1, explain: 'Unknown unicast is flooded to all other ports. Meanwhile the source is learned on port 2.' },
      { q: 'docker0 shows `ageing_time 30000` in `ip -d link`. How long until an idle learned entry is removed?', options: ['30 000 seconds', '300 seconds', '30 seconds', 'Never'], answer: 1, explain: 'iproute2 prints bridge timers in hundredths of a second: 30000 → 300.00 s, the default.' },
      { q: 'How does the bridge get frames that arrive on its ports?', options: ['It polls the ports', 'It registers an rx_handler on each port, called from __netif_receive_skb_core', 'Through netfilter', 'Through a packet_type for every EtherType'], answer: 1, explain: 'netdev_rx_handler_register(dev, br_handle_frame, port) when the port is added.' },
      { q: 'With vlan_filtering enabled, what is the FDB key?', options: ['MAC only', 'MAC and VLAN id', 'IP address', 'Port number'], answer: 1, explain: 'struct net_bridge_fdb_key holds the address and the vlan_id.' },
    ],
    practical: { task: 'Which address of a received frame does a bridge learn into its FDB: source or destination?', accept: ['source', 'the source', 'source mac', 'src', 'source address', 'the source mac'], hint: 'Which address proves the station is behind the ingress port?', explain: 'The source MAC: a frame from X on port p proves X is reachable through p.' },
    revisitedIn: ['m13-vlan'],
  }),

  /* ------------------------------------------------------------------ 10 */
  L({
    id: 'm13-vlan', title: 'VLAN processing: 802.1Q tags in the kernel',
    summary: 'How Linux receives, creates and sends 802.1Q-tagged frames: the 4-byte tag, VLAN devices like eth0.100, hardware tag offload into skb->vlan_tci, and software tag insertion by pushing 4 bytes and moving the MAC addresses.',
    prerequisites: ['m13-skbops', 'm13-bridge', 'm1-endian'],
    intro: [
      'A **VLAN** (virtual LAN) splits one physical Ethernet into several isolated broadcast domains, like painting the cables in different colours. Frames carry an **802.1Q tag** of 4 bytes, inserted between the source MAC and the EtherType. First comes a 16-bit **TPID** of 0x8100, which sits where the EtherType normally is, so old devices see "a frame of type 0x8100". Then comes a 16-bit **TCI**: 3 bits of priority (**PCP**), 1 bit DEI (drop eligible), and a 12-bit VLAN id (**VID**, 1..4094 usable; 0 and 4095 are reserved). The real EtherType follows the tag.',
      'Linux offers two ways to use VLANs. A **VLAN device** (`ip link add link eth0 name eth0.100 type vlan id 100`, code in `net/8021q/`) is a net_device of its own: packets sent on eth0.100 get tag 100, and tagged frames with VID 100 received on eth0 appear on eth0.100 untagged. Or a **VLAN-aware bridge** (`vlan_filtering 1`) keeps per-port VLAN membership and tags or untags frames as they cross ports, like a hardware switch: an **access** port carries one VLAN untagged, a **trunk port** carries several, tagged.',
      'Inside the kernel, a tag can live in two places. It can be **in the packet bytes**, 4 bytes after the MACs. Or it can be **out of band** in `skb->vlan_tci` and `skb->vlan_proto`, with the bytes untagged. The out-of-band form is called **hardware acceleration**: NICs that support **rx-vlan-offload** strip the tag on receive and report it in the descriptor, and NICs with **tx-vlan-offload** insert it on transmit from the descriptor (together, rx/tx-vlan-offload). **The stack prefers the out-of-band form**: on receive, `__netif_receive_skb_core()` moves an in-band tag out with `skb_vlan_untag()` before looking for a VLAN device. On the course machine `ethtool -k lo` (ethtool 6.7) printed `rx-vlan-offload: off [fixed]`, `tx-vlan-offload: off [fixed]` and `vlan-challenged: on [fixed]`: loopback cannot carry VLANs at all. A real NIC typically shows the offloads on, and they can be toggled with `ethtool -K eth0 rxvlan off`.',
      'If the transmitting device cannot insert tags, the core puts the tag into the bytes just before the driver. `__vlan_insert_tag()` calls `skb_push(skb, 4)`, moves the 12 bytes of destination and source MAC 4 bytes towards head, and writes 0x8100 and the TCI into the gap, in **network byte order** (big-endian). The lab\'s VLAN scenario and the program both do exactly that.',
    ],
    terms: [
      { term: 'VLAN', meaning: 'A virtual LAN: an isolated broadcast domain identified by a 12-bit VLAN id on a shared Ethernet.' },
      { term: '802.1Q tag', meaning: '4 bytes after the source MAC: TPID 0x8100 and the TCI.' },
      { term: 'TPID', meaning: 'Tag Protocol Identifier: 0x8100 for 802.1Q, 0x88a8 for the outer tag of 802.1ad (QinQ).' },
      { term: 'TCI', meaning: 'Tag Control Information: PCP (3 bits) | DEI (1 bit) | VID (12 bits).' },
      { term: 'VID', meaning: 'VLAN id, 12 bits: 1..4094 usable.' },
      { term: 'PCP', meaning: 'Priority Code Point: 3-bit priority used for QoS (802.1p).' },
      { term: 'VLAN device', meaning: 'A net_device such as eth0.100 that adds/removes one tag on top of a real device.' },
      { term: '`skb->vlan_tci`', meaning: 'Out-of-band storage of a tag that is not in the packet bytes (hardware-accelerated form).' },
      { term: 'rx/tx-vlan-offload', meaning: 'NIC features that strip tags on receive / insert them on transmit.' },
      { term: 'Access / trunk port', meaning: 'Switch terms: an access port carries one VLAN untagged; a trunk carries several, tagged.' },
    ],
    lab: { id: 'm13-skb', props: { scenario: 'vlan', scenarios: ['vlan', 'tx'] }, caption: 'Step the **VLAN** scenario: after the Ethernet header and packet are in place, watch insert push 4 bytes and move the MAC bytes (marked E) 4 bytes towards head, leaving the V bytes in the gap before the EtherType. Strip reverses it. Try inserting a tag with only 2 bytes of headroom (reserve less) to see why skb_cow_head() exists.' },
    program: { realOnly: true, note: 'A user-space MODEL of __vlan_insert_tag() and of stripping a tag, on an sk_buff-like buffer. Step through vlan_insert and watch the memmove of 12 bytes, then the four tag bytes written big-endian. The hex dumps show the frame before, tagged and after.', code: `// A user-space MODEL of inserting and removing an 802.1Q tag in an sk_buff. Not kernel code.
// It follows __vlan_insert_tag() in Linux 7.0 (include/linux/if_vlan.h): push 4 bytes,
// move the two MAC addresses 4 bytes forward, then write TPID 0x8100 and the TCI.
#include <stdio.h>
#include <string.h>

#define ETH_ALEN 6
#define VLAN_HLEN 4

struct sk_buff { unsigned int len; unsigned char *head, *data; };

unsigned char *skb_push(struct sk_buff *skb, unsigned int n) { skb->data -= n; skb->len += n; return skb->data; }
unsigned char *skb_pull(struct sk_buff *skb, unsigned int n) { skb->data += n; skb->len -= n; return skb->data; }

void dump(const char *what, const struct sk_buff *skb) {
    printf("%-14s headroom %2td:", what, skb->data - skb->head);
    for (unsigned int i = 0; i < skb->len; i++) printf(" %02x", skb->data[i]);
    printf("\\n");
}

void vlan_insert(struct sk_buff *skb, unsigned int vid, unsigned int pcp) {
    unsigned int tci = (pcp << 13) | (vid & 0x0fff);   // PCP(3) DEI(1) VID(12)
    skb_push(skb, VLAN_HLEN);
    memmove(skb->data, skb->data + VLAN_HLEN, 2 * ETH_ALEN);  // dst + src MAC move to the front
    skb->data[12] = 0x81; skb->data[13] = 0x00;               // TPID, big-endian
    skb->data[14] = (unsigned char)(tci >> 8);
    skb->data[15] = (unsigned char)(tci & 0xff);
}

unsigned int vlan_strip(struct sk_buff *skb) {
    unsigned int tci = (unsigned int)(skb->data[14] << 8 | skb->data[15]);
    memmove(skb->data + VLAN_HLEN, skb->data, 2 * ETH_ALEN);  // MACs move back over the tag
    skb_pull(skb, VLAN_HLEN);
    return tci;
}

int main(void) {
    unsigned char buf[64];
    struct sk_buff s = { 0, buf, buf + 16 }, *skb = &s;        // 16 bytes of headroom
    // an untagged frame: dst MAC, src MAC, EtherType 0x0800 (IPv4), 2 payload bytes
    const unsigned char frame[] = { 0x02,0,0,0,0,0xbb,  0x02,0,0,0,0,0xaa,  0x08,0x00,  0x45,0x00 };
    memcpy(skb->data, frame, sizeof frame);
    skb->len = sizeof frame;
    dump("untagged", skb);

    vlan_insert(skb, 100, 5);                                  // VLAN 100, priority 5
    dump("tagged VID 100", skb);

    unsigned int tci = vlan_strip(skb);
    printf("stripped TCI 0x%04x: PCP %u, DEI %u, VID %u\\n", tci, tci >> 13, (tci >> 12) & 1, tci & 0x0fff);
    dump("untagged again", skb);
    return 0;
}
` },
    internals: [
      '**Insert.** The real insert (Linux 7.0, `include/linux/if_vlan.h`, abridged, not runnable here):\n```\nstatic inline int __vlan_insert_inner_tag(struct sk_buff *skb,\n\t\t\t\t\t  __be16 vlan_proto, u16 vlan_tci,\n\t\t\t\t\t  unsigned int mac_len)\n{\n\t…\n\tif (skb_cow_head(skb, meta_len + VLAN_HLEN) < 0)\n\t\treturn -ENOMEM;\n\n\tskb_push(skb, VLAN_HLEN);\n\n\t/* Move the mac header sans proto to the beginning of the new header. */\n\tif (likely(mac_len > ETH_TLEN))\n\t\tskb_postpush_data_move(skb, VLAN_HLEN, mac_len - ETH_TLEN);\n\t…\n\tveth->h_vlan_proto = vlan_proto;\n\t…\n\tveth->h_vlan_TCI = htons(vlan_tci);\n\n\treturn 0;\n}\n```\nWith mac_len = ETH_HLEN (14) and ETH_TLEN (2), it moves 12 bytes: the two MACs.',
      '**Constants.** From the same header: `VLAN_HLEN 4`, `VLAN_ETH_HLEN 18`, `VLAN_PRIO_SHIFT 13`, `VLAN_VID_MASK 0x0fff`. A TCI for priority 5, VLAN 100 is (5 << 13) | 100 = 0xa064, sent as the bytes a0 64.',
      '**Receive.** Once the tag is in `skb->vlan_tci` (from hardware or `skb_vlan_untag()`), `__netif_receive_skb_core()` calls `vlan_do_receive()`. It finds the VLAN device for {real device, VID} (`vlan_find_dev()`), sets `skb->dev` to it and clears the tag, and the frame is processed again as if it had arrived on eth0.100. If no VLAN device matches, the frame is marked PACKET_OTHERHOST and usually dropped later (or handled by a bridge).',
      '**Transmit.** Through eth0.100, `vlan_dev_hard_start_xmit()` stores the tag with `__vlan_hwaccel_put_tag(skb, vlan_proto, vlan_tci)` and calls `dev_queue_xmit()` on the real device. Before the real driver, `validate_xmit_vlan()` checks the real device\'s features. Without tx-vlan-offload it calls `__vlan_hwaccel_push_inside()`, which does the in-band insertion above.',
      '**Filter in hardware.** NICs can drop frames for VLANs nobody configured. Creating eth0.100 calls the real device\'s `ndo_vlan_rx_add_vid(dev, proto, 100)`, so the NIC accepts VID 100 (feature `rx-vlan-filter`).',
      '**Stack tags.** QinQ (802.1ad) uses an outer tag with TPID 0x88a8 and an inner 0x8100 tag. The kernel supports it with `type vlan protocol 802.1ad`; `skb_vlan_untag()` removes one tag per pass.',
    ],
    experiments: [
      'In the program, insert a second tag (VID 200) before stripping, and check that the frame now has two 81 00 sequences. Which one does vlan_strip remove?',
      'Change the priority to 7 and the VID to 4095. What TCI is printed? Why is 4095 not a usable VID?',
      'Give the buffer only 2 bytes of headroom (`buf + 2`). The model does not check: what does the kernel do instead (see internals)?',
      'In the lab, run VLAN and compare data before insert and after strip. They are equal, and len too.',
    ],
    debug: {
      brief: 'A VLAN-insertion routine tags frames with priority 5, VLAN 100, but the switch on the other end puts them in VLAN 1184 with priority 3.',
      code: `// MODEL: insert an 802.1Q tag (see the lesson program) and read it back like a receiver.
#include <stdio.h>
#include <stdint.h>
#include <string.h>

int main(void) {
    unsigned char buf[64] = {0};
    unsigned char *data = buf + 16;                   // 16 bytes of headroom
    const unsigned char frame[] = { 0x02,0,0,0,0,0xbb, 0x02,0,0,0,0,0xaa, 0x08,0x00 };
    memcpy(data, frame, sizeof frame);

    uint16_t tci = (uint16_t)((5 << 13) | 100);       // priority 5, VLAN 100
    data -= 4;                                        // skb_push(skb, 4)
    memmove(data, data + 4, 12);                      // move both MACs forward
    data[12] = 0x81; data[13] = 0x00;                 // TPID 0x8100
    memcpy(data + 14, &tci, 2);                       // write the TCI

    // what a switch or tcpdump reads: big-endian TCI after the TPID
    unsigned int wire = (unsigned int)(data[14] << 8 | data[15]);
    printf("tag bytes: %02x %02x %02x %02x\\n", data[12], data[13], data[14], data[15]);
    printf("receiver sees PCP %u, VID %u\\n", wire >> 13, wire & 0x0fff);
    return 0;
}
`, realOnly: true,
      hint: 'Look at the two TCI bytes on the wire. In which order did memcpy write a uint16_t on x86-64?',
      rootCause: 'memcpy copies the uint16_t as it is stored in memory. x86-64 is little-endian, so 0xa064 is written as 64 a0. A receiver reads the TCI big-endian (network byte order): 0x64a0 = priority 3, VID 0x4a0 = 1184.',
      fix: 'Convert to network byte order first: `uint16_t be = htons(tci); memcpy(data + 14, &be, 2);` or write the bytes explicitly as the lesson program does. The kernel does `veth->h_vlan_TCI = htons(vlan_tci);`.',
    },
    quiz: [
      { q: 'How many bytes does an 802.1Q tag add to a frame?', options: ['2', '4', '8', '12'], answer: 1, explain: 'TPID (2) + TCI (2) = 4 bytes, VLAN_HLEN.' },
      { q: 'When inserting a tag in software, which bytes move?', options: ['The payload moves 4 bytes towards the tail', 'The 12 bytes of the two MAC addresses move 4 bytes towards head', 'The EtherType moves to the front', 'Nothing moves; the tag goes at the end'], answer: 1, explain: 'skb_push(4) opens room at the front; the MACs are moved into it, leaving a gap right before the EtherType for the tag.' },
      { q: 'A NIC with rx-vlan-offload receives a tagged frame. Where is the tag when the stack sees the skb?', options: ['Still in the bytes at offset 12', 'In skb->vlan_tci, and the bytes are untagged', 'Lost', 'In skb->cb'], answer: 1, explain: 'The NIC strips it and reports it in the descriptor; the driver calls __vlan_hwaccel_put_tag().' },
      { q: 'What is the TCI for priority 3, DEI 0, VID 10?', options: ['0x300a', '0x600a', '0x0a03', '0x3000'], answer: 1, explain: '(3 << 13) | 10 = 0x6000 | 0x000a = 0x600a.' },
    ],
    practical: { task: 'Write the iproute2 command that creates a VLAN device named eth0.100 for VLAN id 100 on top of eth0.', accept: ['ip link add link eth0 name eth0.100 type vlan id 100', 'ip link add link eth0 eth0.100 type vlan id 100', 'sudo ip link add link eth0 name eth0.100 type vlan id 100'], hint: 'ip link add link <real dev> name <new> type vlan id <vid>', explain: '`ip link add link eth0 name eth0.100 type vlan id 100` loads 8021q if needed and creates the device; bring it up with `ip link set eth0.100 up`.' },
  }),

  /* ------------------------------------------------------------------ 11 */
  L({
    id: 'm13-fib', title: 'Routing, the FIB and the neighbour subsystem',
    summary: 'How Linux chooses where an IPv4 packet goes: longest-prefix match in routing tables selected by policy rules (the FIB). Then the neighbour subsystem resolves the next hop\'s MAC with ARP, queueing packets while it waits.',
    prerequisites: ['m13-napi', 'm7-trie', 'm3-bitwise'],
    intro: [
      'Every IPv4 packet the host sends or forwards needs two answers, like a letter that needs both a town and a street door. **Where to?** The **routing** step looks the destination address up in the **FIB** (Forwarding Information Base) and returns a route: an output device and a **next hop**. The next hop is either a gateway address or "directly connected" (the destination itself). **To which MAC?** The **neighbour subsystem** maps the next hop\'s IP address to a link-layer address, using ARP for IPv4 (Neighbour Discovery for IPv6).',
      'The FIB is made of **routing tables**, each a set of prefixes such as `10.0.0.0/8`. A destination may match several. **The longest prefix match wins**, because it is the most specific. `0.0.0.0/0` matches everything and is the **default route**. Linux stores each table as an **LC-trie** (`net/ipv4/fib_trie.c`), a compressed binary trie that finds the longest match in a few memory reads even with a million routes. A **policy routing rule** decides which table to search: `ip rule show` on the course machine printed `0: from all lookup local`, `32766: from all lookup main` and `32767: from all lookup default`. The **local** table holds the host\'s own addresses (`ip route show table local dev lo` lists `local 127.0.0.1 proto kernel scope host src 127.0.0.1` among others). **main** is what `ip route` shows.',
      'The neighbour subsystem (`net/core/neighbour.c`, with `net/ipv4/arp.c` for IPv4) keeps a table of **struct neighbour** entries: IP address, MAC address, and a **NUD state**. A new entry starts **INCOMPLETE**: the kernel sends an ARP request and **queues** the packet on the entry. When the reply arrives the entry becomes **REACHABLE**, the queued packets are sent, and later packets go straight out. After a while without confirmation it becomes **STALE**, then DELAY and PROBE as the kernel re-checks. Entries that never answer become **FAILED**. `ip neigh` shows these states. Values on the course machine: `/proc/sys/net/ipv4/neigh/default/gc_thresh1`, `gc_thresh2` and `gc_thresh3` are 128, 512 and 1024 (the neighbour table starts garbage-collecting above 128 entries and refuses new entries above 1024), and `base_reachable_time_ms` is 30000: a REACHABLE entry stays so for a random 15 to 45 seconds after the last confirmation.',
      'Transmit ties the two together: `ip_route_output()` → FIB lookup → a cached route attached to the skb (and cached on a connected socket) → `ip_finish_output2()` → `neigh_output()`. The cached route is an rtable (`struct rtable`), a kind of dst_entry. `neigh_output()` either copies a cached hardware header in front of the packet (fast) or calls `neigh_resolve_output()`, which starts or waits for ARP. The program models both steps with a linear-scan FIB and a tiny neighbour table.',
    ],
    terms: [
      { term: 'FIB', meaning: 'Forwarding Information Base: the kernel\'s routing tables, used for every forwarding decision.' },
      { term: 'Route / prefix', meaning: 'A destination network such as 10.0.0.0/8 with an output device and optional gateway.' },
      { term: 'Longest prefix match', meaning: 'Among matching routes, pick the one with the longest prefix length.' },
      { term: 'Default route', meaning: '0.0.0.0/0: matches every address. Used when nothing more specific does.' },
      { term: 'Next hop', meaning: 'The neighbour the packet is handed to: the gateway, or the destination itself on a connected network.' },
      { term: 'LC-trie', meaning: 'Level-compressed trie: the data structure of fib_trie.c for fast longest-prefix lookup.' },
      { term: 'Policy routing rule', meaning: 'An `ip rule` entry selecting which routing table to search (by source, mark, interface…).' },
      { term: 'struct neighbour', meaning: 'A neighbour-table entry: IP, MAC, NUD state, a queue of packets waiting for resolution.' },
      { term: 'NUD state', meaning: 'Neighbour Unreachability Detection state: INCOMPLETE, REACHABLE, STALE, DELAY, PROBE, FAILED, NOARP, PERMANENT.' },
      { term: 'dst_entry / rtable', meaning: 'A routing decision cached and attached to skbs and sockets: output function, device, MTU, neighbour.' },
    ],
    program: { realOnly: true, note: 'A user-space MODEL: a 4-route FIB searched by linear scan for the longest match, then a neighbour table with INCOMPLETE and REACHABLE states. Step through fib_lookup for 10.1.2.7 and see three routes match while the /24 wins; then see two packets for the same gateway share one INCOMPLETE entry until the ARP reply flushes them. Routes and addresses are examples.', code: `// A user-space MODEL of IPv4 output: FIB longest-prefix match, then the
// neighbour (ARP) table for the next hop. Not kernel code. Linux 7.0 stores
// the FIB in an LC-trie (net/ipv4/fib_trie.c) and the neighbour table in a hash
// (net/core/neighbour.c); a linear scan gives the same answers, more slowly.
#include <stdio.h>
#include <stdint.h>

#define NUD_INCOMPLETE 0x01          // values from <linux/neighbour.h>
#define NUD_REACHABLE  0x02

struct route { uint32_t prefix; int plen; uint32_t gw; const char *dev; };
struct neigh { uint32_t ip; unsigned char mac[6]; int state; int queued; };

#define IP(a, b, c, d) (((uint32_t)(a) << 24) | ((uint32_t)(b) << 16) | ((uint32_t)(c) << 8) | (uint32_t)(d))

// an example table, like \`ip route\` might print (gw 0 = directly connected)
struct route fib[] = {
    { IP(0, 0, 0, 0),      0, IP(192, 168, 1, 1), "eth0" },   // default via 192.168.1.1
    { IP(192, 168, 1, 0), 24, 0,                  "eth0" },   // 192.168.1.0/24 dev eth0
    { IP(10, 0, 0, 0),     8, IP(192, 168, 1, 254), "eth0" }, // 10.0.0.0/8 via .254
    { IP(10, 1, 2, 0),    24, 0,                  "eth1" },   // 10.1.2.0/24 dev eth1
};
struct neigh ntab[8];
int nneigh = 0;

static uint32_t mask(int plen) { return plen == 0 ? 0 : 0xffffffffu << (32 - plen); }
static void ipstr(uint32_t a, char *s) { sprintf(s, "%u.%u.%u.%u", a >> 24, (a >> 16) & 255, (a >> 8) & 255, a & 255); }

const struct route *fib_lookup(uint32_t dst) {
    const struct route *best = NULL;
    for (unsigned i = 0; i < sizeof fib / sizeof fib[0]; i++)
        if ((dst & mask(fib[i].plen)) == fib[i].prefix && (!best || fib[i].plen > best->plen))
            best = &fib[i];
    return best;
}

void ip_output(uint32_t dst) {
    char d[16], h[16];
    ipstr(dst, d);
    const struct route *r = fib_lookup(dst);
    if (!r) { printf("%-12s no route: -ENETUNREACH\\n", d); return; }
    uint32_t nh = r->gw ? r->gw : dst;           // on-link: the next hop is the destination itself
    ipstr(nh, h);
    printf("%-12s matches /%-2d -> next hop %s dev %s: ", d, r->plen, h, r->dev);
    for (int i = 0; i < nneigh; i++)
        if (ntab[i].ip == nh) {
            if (ntab[i].state == NUD_REACHABLE) {
                printf("REACHABLE, send to %02x:..:%02x\\n", ntab[i].mac[0], ntab[i].mac[5]);
            } else {
                ntab[i].queued++;
                printf("INCOMPLETE, queue packet (%d waiting)\\n", ntab[i].queued);
            }
            return;
        }
    ntab[nneigh].ip = nh; ntab[nneigh].state = NUD_INCOMPLETE; ntab[nneigh].queued = 1; nneigh++;
    printf("no entry: create INCOMPLETE, queue packet, send ARP who-has %s\\n", h);
}

void arp_reply(uint32_t ip, unsigned char last) {
    for (int i = 0; i < nneigh; i++)
        if (ntab[i].ip == ip) {
            unsigned char mac[6] = {0x02, 0, 0, 0, 0, last};
            for (int k = 0; k < 6; k++) ntab[i].mac[k] = mac[k];
            ntab[i].state = NUD_REACHABLE;
            char s[16]; ipstr(ip, s);
            printf("ARP reply from %s: REACHABLE, flush %d queued packet(s)\\n", s, ntab[i].queued);
            ntab[i].queued = 0;
        }
}

int main(void) {
    ip_output(IP(10, 1, 2, 7));      // the /24 on eth1 beats the /8 and the default
    ip_output(IP(10, 9, 9, 9));      // only the /8 and the default match
    ip_output(IP(8, 8, 8, 8));       // only the default route matches
    ip_output(IP(10, 9, 0, 1));      // same next hop as 10.9.9.9: no second ARP
    arp_reply(IP(192, 168, 1, 254), 0xfe);
    ip_output(IP(10, 9, 9, 9));
    return 0;
}
` },
    internals: [
      '**State values.** NUD states are in `include/uapi/linux/neighbour.h`, identical in kernel and user space: `NUD_INCOMPLETE 0x01, NUD_REACHABLE 0x02, NUD_STALE 0x04, NUD_DELAY 0x08, NUD_PROBE 0x10, NUD_FAILED 0x20, NUD_NOARP 0x40, NUD_PERMANENT 0x80, NUD_NONE 0x00`. They are bits so the kernel can test groups (`NUD_VALID`, `NUD_CONNECTED`). `struct neighbour` is 424 bytes on the course machine (BTF).',
      '**Route a received packet.** `ip_rcv_finish()` → `ip_route_input_noref()` → `fib_lookup()` walks the rules (local, main, default) and calls `fib_table_lookup()` on each table until one matches. The result (`struct fib_result`) names a `fib_nh`/nexthop with device and gateway, and the type (RTN_LOCAL → deliver here, RTN_UNICAST → forward, RTN_UNREACHABLE, RTN_BLACKHOLE…).',
      '**Walk the trie.** The LC-trie stores prefixes as keys in a binary trie whose nodes may branch on several bits at once (a node with 2^n children consumes n bits). Its leaves hold all prefixes sharing that key. Lookup descends to a leaf, then backtracks to shorter prefixes if the leaf does not match. `/proc/net/fib_trie` prints the trie and `/proc/net/fib_triestat` its statistics.',
      '**Fast path.** When a neighbour entry is valid, its cached Ethernet header (`hh_cache`) is copied in front of the skb by `neigh_hh_output()`: one 16-byte copy, no lookups. Unresolved entries hold at most `unres_qlen_bytes` of queued packets; the oldest are dropped beyond that.',
      '**Timers.** The neighbour state machine runs on timers. REACHABLE → STALE after reachable_time without confirmation (TCP ACKs confirm reachability for free via `dst_confirm`). A STALE entry used for sending → DELAY (5 s, `delay_first_probe_time`) → PROBE (unicast ARP, `ucast_solicit` tries) → REACHABLE or FAILED.',
      '**Cache routes.** Route caching is per socket and per nexthop today; the global IPv4 route cache was removed in Linux 3.6. Changes to routes or links bump a generation counter, which invalidates cached dst entries lazily.',
    ],
    experiments: [
      'In the program, add a host route `{ IP(10,1,2,7), 32, 0, "eth2" }` and predict which route 10.1.2.7 now uses.',
      'Delete the default route from the array and run. What does 8.8.8.8 print?',
      'Add a STALE state (0x04) and make ip_output send immediately on STALE while counting a probe, as Linux does.',
      'On a Linux machine run `ip route get 8.8.8.8` and `ip neigh` to see the FIB answer and the neighbour entry of your gateway.',
    ],
    debug: {
      brief: 'A FIB lookup finds the /8 and the /24 but says "no route" for 8.8.8.8, although there is a default route. gcc gives no warning.',
      code: `// MODEL of a FIB longest-prefix match (see the lesson program).
#include <stdio.h>
#include <stdint.h>

struct route { uint32_t prefix; int plen; const char *via; };
struct route fib[] = {
    { 0x00000000,  0, "default via 192.168.1.1" },
    { 0x0a000000,  8, "10.0.0.0/8 via 192.168.1.254" },
    { 0xc0a80100, 24, "192.168.1.0/24 dev eth0" },
};

static uint32_t mask(int plen) { return 0xffffffffu << (32 - plen); }

static const char *lookup(uint32_t dst) {
    const struct route *best = NULL;
    for (unsigned i = 0; i < sizeof fib / sizeof fib[0]; i++)
        if ((dst & mask(fib[i].plen)) == fib[i].prefix && (!best || fib[i].plen > best->plen))
            best = &fib[i];
    return best ? best->via : "no route (ENETUNREACH)";
}

int main(void) {
    printf("10.1.2.3    -> %s\\n", lookup(0x0a010203));
    printf("192.168.1.9 -> %s\\n", lookup(0xc0a80109));
    printf("8.8.8.8     -> %s\\n", lookup(0x08080808));
    return 0;
}
`, realOnly: true,
      hint: 'Evaluate mask(0) by hand. How far does it shift a 32-bit value?',
      rootCause: 'For the default route plen is 0, so `0xffffffffu << 32` shifts by the full width of the type. In C17 that is **undefined behaviour** (6.5.7: the shift count must be less than the width). Here, gcc -O0 on x86-64 emitted a `shl` instruction, which uses only the low 5 bits of the count, so it shifted by 0 and the mask was 0xffffffff: the default route matched only 0.0.0.0. Another compiler or optimisation level may produce anything else.',
      fix: 'Handle 0 separately: `return plen == 0 ? 0 : 0xffffffffu << (32 - plen);` (as the lesson program does), or compute in 64 bits: `(uint32_t)(0xffffffff00000000ull >> plen)`.',
    },
    quiz: [
      { q: 'Routes: 0.0.0.0/0 via A, 10.0.0.0/8 via B, 10.1.0.0/16 via C. Which next hop for 10.1.9.9?', options: ['A', 'B', 'C', 'All three'], answer: 2, explain: 'All three match; /16 is the longest prefix.' },
      { q: 'A packet must go to a gateway whose neighbour entry is INCOMPLETE. What happens to the packet?', options: ['Dropped', 'Queued on the neighbour entry until ARP resolves (or fails)', 'Sent to broadcast', 'Sent with a zero MAC'], answer: 1, explain: 'neigh_resolve_output queues it (within unres_qlen_bytes) and the ARP reply flushes the queue.' },
      { q: 'Which routing table holds the host\'s own addresses, and is searched first?', options: ['main', 'default', 'local', 'there is only one table'], answer: 2, explain: '`ip rule` priority 0 is `from all lookup local`: local and broadcast routes for the host\'s addresses.' },
      { q: 'What is the next hop for a destination on a directly connected network (route without "via")?', options: ['The default gateway', 'The destination address itself', 'The broadcast address', 'There is none'], answer: 1, explain: 'On-link: the kernel ARPs for the destination itself.' },
    ],
    practical: { task: 'Which command (iproute2) shows the neighbour table with entry states such as REACHABLE and STALE?', accept: ['ip neigh', 'ip neighbor', 'ip neighbour', 'ip neigh show', 'ip n', 'ip neighbor show', 'ip neighbour show'], hint: 'ip <object>, where the object is the neighbour table.', explain: '`ip neigh` (or `ip neighbour show`) lists IP, device, MAC and NUD state for each entry.' },
  }),

  /* ------------------------------------------------------------------ 12 */
  L({
    id: 'm13-netfilter', title: 'Netfilter: hooks, priorities and verdicts',
    summary: 'The five IPv4 hook points where netfilter runs functions on every packet: how iptables, nftables, conntrack and NAT register at priorities, what the verdicts mean, and which hooks a packet passes depending on where it is going.',
    prerequisites: ['m13-fib'],
    intro: [
      '**Netfilter** is the framework under every Linux firewall and NAT. It defines checkpoints on the packet path. Each **hook point** is one such checkpoint: kernel code registers functions there, and every packet that passes is handed to those functions in turn. iptables, nftables, connection tracking and NAT are all just users of these hooks. IPv4 has five hooks, placed around the routing decision. **PREROUTING** (NF_INET_PRE_ROUTING) sees every packet that arrives, before routing. Routing then decides. For this host, the packet passes **INPUT** (NF_INET_LOCAL_IN) and is delivered to a socket. For another host, it passes **FORWARD** and then **POSTROUTING** (NF_INET_POST_ROUTING) on the way out. Packets created by local processes pass **OUTPUT** (NF_INET_LOCAL_OUT) after their routing decision, then POSTROUTING. **Which hooks a packet meets depends on where it is going**: that is the lesson of the lab.',
      'Each hook function returns a **verdict**: `NF_ACCEPT` (continue to the next function, then on with the path), `NF_DROP` (free the packet, stop), `NF_STOLEN` (the function took ownership, stop quietly), `NF_QUEUE` (send it to a user-space program via nfnetlink_queue) or `NF_REPEAT`. The values are fixed in the UAPI header: `NF_DROP 0`, `NF_ACCEPT 1`, `NF_STOLEN 2`, `NF_QUEUE 3`, `NF_REPEAT 4`.',
      'Order matters, so each registration (a struct nf_hook_ops) has a **priority**. **Lower runs first.** The standard IPv4 priorities (`include/uapi/linux/netfilter_ipv4.h`): raw -300, **conntrack -200**, mangle -150, **DNAT -100**, **filter 0**, security 50, **SNAT 100**, and conntrack confirm at INT_MAX. So in PREROUTING, connection tracking sees a packet before DNAT rewrites its destination. And DNAT happens **before** routing, which is how port-forwarding turns a "local" packet into a "forwarded" one. The program shows exactly that.',
      'The rules you type (`iptables -A INPUT -p tcp --dport 23 -j DROP`, or an nftables chain `type filter hook input priority 0`) are data, evaluated by the hook function that iptables or nftables registered. **A rule in a chain whose hook the packet never passes cannot affect it.** Dropping locally destined telnet in FORWARD does nothing: the classic mistake in this lesson\'s debug challenge.',
    ],
    terms: [
      { term: 'Netfilter', meaning: 'The kernel framework of packet hooks used by iptables, nftables, conntrack and NAT.' },
      { term: 'Hook point', meaning: 'A fixed place on the packet path where registered functions run: PREROUTING, INPUT, FORWARD, OUTPUT, POSTROUTING.' },
      { term: 'struct nf_hook_ops', meaning: 'A registration: hook function, protocol family, hook number and priority.' },
      { term: 'Verdict', meaning: 'A hook function\'s decision: NF_ACCEPT, NF_DROP, NF_STOLEN, NF_QUEUE, NF_REPEAT.' },
      { term: 'Priority', meaning: 'Order of hook functions at one hook point. Lower values run first.' },
      { term: 'conntrack', meaning: 'Connection tracking: records each flow\'s state so rules can match "established" and NAT can be applied consistently.' },
      { term: 'DNAT / SNAT', meaning: 'Destination / source NAT: rewrite the destination (PREROUTING/OUTPUT) or source (POSTROUTING) address and port.' },
      { term: 'iptables / nftables', meaning: 'User-space tools and kernel modules that turn rule sets into netfilter hook functions.' },
    ],
    lab: { id: 'm13-netfilter', caption: 'Pick a destination and a place for a DROP rule. Step to see the hooks in order and the routing decision between them. Put the rule in FORWARD and send a packet to this host: the start note already tells you the rule will never see it. Then move the rule to INPUT.' },
    program: { realOnly: true, note: 'A user-space MODEL of netfilter: per-hook arrays of nf_hook_ops sorted by priority, a nf_hook() loop that stops at the first NF_DROP, and an ip_rcv() that calls the hooks around a routing decision. Real verdict values and priorities. Step the third packet: DNAT at priority -100 rewrites its destination, so routing sends it to FORWARD instead of INPUT.', code: `// A user-space MODEL of netfilter hook chains. Not kernel code.
// In Linux 7.0 each hook point (PRE_ROUTING, LOCAL_IN, FORWARD, LOCAL_OUT,
// POST_ROUTING) has an array of hook functions sorted by priority;
// nf_hook_slow() calls them in order until one returns something other than
// NF_ACCEPT. Verdict values and priorities are the real ones from
// <linux/netfilter.h> and <linux/netfilter_ipv4.h>.
#include <stdio.h>
#include <stdint.h>

#define NF_DROP   0
#define NF_ACCEPT 1

enum { PRE_ROUTING, LOCAL_IN, FORWARD, LOCAL_OUT, POST_ROUTING, NHOOKS };
static const char *hook_name[NHOOKS] = { "PRE_ROUTING", "LOCAL_IN", "FORWARD", "LOCAL_OUT", "POST_ROUTING" };

struct pkt { uint32_t saddr, daddr; uint16_t dport; };
typedef unsigned int nf_hookfn(void *priv, struct pkt *p);

struct nf_hook_ops { nf_hookfn *hook; int priority; const char *name; };

static unsigned int conntrack(void *priv, struct pkt *p) { (void)priv; (void)p; return NF_ACCEPT; }
static unsigned int dnat(void *priv, struct pkt *p) {       // port 8080 on this host -> 10.0.0.2:80
    (void)priv;
    if (p->dport == 8080) { p->daddr = 0x0a000002; p->dport = 80; printf("      dnat: rewrote destination to 10.0.0.2:80\\n"); }
    return NF_ACCEPT;
}
static unsigned int filter_in(void *priv, struct pkt *p) {  // like: -A INPUT -p tcp --dport 23 -j DROP
    (void)priv;
    return p->dport == 23 ? NF_DROP : NF_ACCEPT;
}

// per-hook chains, already sorted by priority (the kernel sorts when hooks register)
static struct nf_hook_ops pre[] = { { conntrack, -200, "conntrack" }, { dnat, -100, "nat dst" } };
static struct nf_hook_ops in[]  = { { filter_in, 0, "filter INPUT" } };
static struct nf_hook_ops *chain[NHOOKS] = { pre, in, NULL, NULL, NULL };
static int nchain[NHOOKS] = { 2, 1, 0, 0, 0 };

// nf_hook_slow(): run the chain; 1 = continue to okfn, 0 = packet dropped
int nf_hook(int hook, struct pkt *p) {
    for (int i = 0; i < nchain[hook]; i++) {
        unsigned int v = chain[hook][i].hook(NULL, p);
        printf("    %-12s prio %4d %-13s -> %s\\n", hook_name[hook], chain[hook][i].priority,
               chain[hook][i].name, v == NF_ACCEPT ? "NF_ACCEPT" : "NF_DROP");
        if (v == NF_DROP) return 0;
    }
    if (nchain[hook] == 0) printf("    %-12s (no hooks registered)\\n", hook_name[hook]);
    return 1;
}

// the IPv4 receive path calls the hooks at fixed points
void ip_rcv(struct pkt p, uint32_t my_addr) {
    printf("packet to port %u\\n", p.dport);
    if (!nf_hook(PRE_ROUTING, &p)) { printf("  dropped\\n"); return; }
    if (p.daddr == my_addr) {                    // routing decision: local delivery
        if (!nf_hook(LOCAL_IN, &p)) { printf("  dropped\\n"); return; }
        printf("  delivered to the local socket on port %u\\n", p.dport);
    } else {                                     // routing decision: forward
        if (!nf_hook(FORWARD, &p) || !nf_hook(POST_ROUTING, &p)) { printf("  dropped\\n"); return; }
        printf("  forwarded to %u.%u.%u.%u:%u\\n", p.daddr >> 24, (p.daddr >> 16) & 255,
               (p.daddr >> 8) & 255, p.daddr & 255, p.dport);
    }
}

int main(void) {
    uint32_t me = 0xc0a80105;                    // 192.168.1.5 (example address)
    ip_rcv((struct pkt){ 0x0a000009, me, 22 }, me);
    ip_rcv((struct pkt){ 0x0a000009, me, 23 }, me);
    ip_rcv((struct pkt){ 0x0a000009, me, 8080 }, me);
    return 0;
}
` },
    internals: [
      '**Register.** The registration struct (Linux 7.0 `include/linux/netfilter.h`, not runnable here; 72 bytes per BTF):\n```\nstruct nf_hook_ops {\n\tstruct list_head\tlist;\n\tstruct rcu_head\t\trcu;\n\n\t/* User fills in from here down. */\n\tnf_hookfn\t\t*hook;\n\tstruct net_device\t*dev;\n\tvoid\t\t\t*priv;\n\tu8\t\t\tpf;\n\tenum nf_hook_ops_type\thook_ops_type:8;\n\tunsigned int\t\thooknum;\n\t/* Hooks are ordered in ascending priority. */\n\tint\t\t\tpriority;\n};\n```\nA module calls `nf_register_net_hook(net, &ops)`; registration is per network namespace.',
      '**Invoke.** The protocol code calls, for example, `NF_HOOK(NFPROTO_IPV4, NF_INET_PRE_ROUTING, net, NULL, skb, dev, NULL, ip_rcv_finish)`. If no functions are registered, it calls `ip_rcv_finish` directly (a static key makes this almost free). Otherwise `nf_hook_slow()` walks the per-netns `struct nf_hook_entries` array for that hook in priority order. On NF_ACCEPT from all of them, it calls the continuation function ("okfn").',
      '**Priorities.** The full priority list from the UAPI header (`include/uapi/linux/netfilter_ipv4.h`):\n```\nNF_IP_PRI_FIRST = INT_MIN,\nNF_IP_PRI_RAW_BEFORE_DEFRAG = -450,\nNF_IP_PRI_CONNTRACK_DEFRAG = -400,\nNF_IP_PRI_RAW = -300,\nNF_IP_PRI_SELINUX_FIRST = -225,\nNF_IP_PRI_CONNTRACK = -200,\nNF_IP_PRI_MANGLE = -150,\nNF_IP_PRI_NAT_DST = -100,\nNF_IP_PRI_FILTER = 0,\nNF_IP_PRI_SECURITY = 50,\nNF_IP_PRI_NAT_SRC = 100,\nNF_IP_PRI_SELINUX_LAST = 225,\nNF_IP_PRI_CONNTRACK_HELPER = 300,\nNF_IP_PRI_CONNTRACK_CONFIRM = INT_MAX,\nNF_IP_PRI_LAST = INT_MAX,\n```',
      '**Track and NAT.** Conntrack (`net/netfilter/nf_conntrack_core.c`) creates an entry for the first packet of a flow at PREROUTING or OUTPUT, and confirms it at the last hook (INPUT or POSTROUTING) if the packet survived. NAT is only evaluated for that first packet. The resulting mapping is stored in the conntrack entry and applied to every later packet of the flow, in both directions.',
      '**Other families.** IPv6 has the same five hooks. ARP, bridge (NFPROTO_BRIDGE, for ebtables / nft bridge) and netdev (ingress/egress on one device, the earliest and latest points) have their own. `nft list hooks` (in recent nftables versions) shows every function registered on each hook, with its priority.',
      '**Cost.** Every registered function runs for every packet at its hook, so long linear iptables chains are slow. nftables uses sets and maps (hash and interval trees) to match many addresses in one lookup. Forwarding also needs `net.ipv4.ip_forward = 1` (it is 1 on the course machine because Docker enables it).',
    ],
    experiments: [
      'In the program, register `filter_in` at FORWARD as well and send a packet to port 23 of another host.',
      'Change dnat to rewrite port 8080 to this host\'s own address and port 80. Which hooks does the packet pass now?',
      'Add an OUTPUT path (a local_out() function calling LOCAL_OUT then POST_ROUTING) and register a SNAT-like hook at priority 100 in POST_ROUTING.',
      'In the lab, choose "Sent by a local process" and put the DROP rule in PREROUTING. Does the rule see the packet?',
    ],
    debug: {
      brief: 'An administrator wants to block telnet to this machine and adds a DROP rule for port 23. Telnet to the machine still connects.',
      code: `// MODEL of netfilter hooks (see the lesson program). Goal: block telnet (port 23)
// to THIS host, so a DROP hook is registered.
#include <stdio.h>
#include <stdint.h>

#define NF_DROP   0
#define NF_ACCEPT 1
enum { PRE_ROUTING, LOCAL_IN, FORWARD, LOCAL_OUT, POST_ROUTING, NHOOKS };

typedef unsigned int nf_hookfn(uint16_t dport);
static unsigned int drop_telnet(uint16_t dport) { return dport == 23 ? NF_DROP : NF_ACCEPT; }

static nf_hookfn *hooks[NHOOKS];                 // one hook per point, for brevity

static int nf_hook(int point, uint16_t dport) { return !hooks[point] || hooks[point](dport) == NF_ACCEPT; }

static void ip_rcv(uint32_t daddr, uint16_t dport, uint32_t me) {
    if (!nf_hook(PRE_ROUTING, dport)) { printf("port %u: dropped in PRE_ROUTING\\n", dport); return; }
    if (daddr == me) {
        if (!nf_hook(LOCAL_IN, dport)) { printf("port %u: dropped in LOCAL_IN\\n", dport); return; }
        printf("port %u: delivered to a local socket\\n", dport);
    } else {
        if (!nf_hook(FORWARD, dport)) { printf("port %u: dropped in FORWARD\\n", dport); return; }
        printf("port %u: forwarded\\n", dport);
    }
}

int main(void) {
    uint32_t me = 0xc0a80105;
    hooks[FORWARD] = drop_telnet;                // like: iptables -A FORWARD -p tcp --dport 23 -j DROP
    ip_rcv(me, 22, me);
    ip_rcv(me, 23, me);
    return 0;
}
`, realOnly: true,
      hint: 'Which hooks does a packet addressed to this host pass?',
      rootCause: 'The DROP hook is registered at FORWARD. Packets addressed to this host go PREROUTING → routing → INPUT and never reach FORWARD, so the rule never runs. (It would block telnet passing through the machine to others.)',
      fix: 'Register the hook at INPUT (LOCAL_IN): `iptables -A INPUT -p tcp --dport 23 -j DROP`, or in nftables a filter chain with `hook input`.',
    },
    quiz: [
      { q: 'A packet arrives and is addressed to this host. Which hooks does it pass?', options: ['PREROUTING, FORWARD, POSTROUTING', 'PREROUTING, INPUT', 'INPUT only', 'OUTPUT, POSTROUTING'], answer: 1, explain: 'PREROUTING for every arriving packet, then INPUT after the routing decision says "local".' },
      { q: 'Why does DNAT run in PREROUTING rather than INPUT?', options: ['It is faster there', 'The new destination must be known before routing decides between local delivery and forwarding', 'INPUT cannot modify packets', 'Historical accident'], answer: 1, explain: 'Rewriting the destination changes the routing decision; doing it after routing would be too late.' },
      { q: 'Two functions are registered at PREROUTING with priorities -100 and -200. Which runs first?', options: ['-100', '-200', 'The one registered first', 'Random'], answer: 1, explain: 'Hooks are ordered in ascending priority: -200 (conntrack) before -100 (DNAT).' },
      { q: 'What is the numeric value of NF_ACCEPT?', options: ['0', '1', '2', '-1'], answer: 1, explain: 'NF_DROP is 0 and NF_ACCEPT is 1 (include/uapi/linux/netfilter.h).' },
    ],
    practical: { task: 'Which netfilter hook does a packet pass when the routing decision says it is for another host (iptables chain name)?', accept: ['forward', 'nf_inet_forward', 'the forward chain', 'forward chain'], hint: 'Neither INPUT nor OUTPUT.', explain: 'FORWARD (NF_INET_FORWARD), followed by POSTROUTING.' },
  }),

  /* ------------------------------------------------------------------ 13 */
  L({
    id: 'm13-qdisc', title: 'Traffic control and queueing disciplines (qdiscs)',
    summary: 'What sits between dev_queue_xmit and the driver: the qdisc of each TX queue, its enqueue/dequeue operations, classless and classful qdiscs, fq_codel as the default, and shaping with a token bucket.',
    prerequisites: ['m13-tx', 'm7-queue'],
    intro: [
      'When the driver cannot take packets as fast as the stack produces them, they have to wait somewhere. Linux makes that waiting room programmable. Every transmit queue of a device has a **queueing discipline (qdisc)**: a software queue with a policy for **which packet leaves next and when**. The subsystem is called **traffic control** (`net/sched/`), configured with the `tc` command. Each qdisc and class is named by a **handle**, written major:minor, such as 1: or 1:10.',
      'A qdisc type is a table of operations, Qdisc_ops (`struct Qdisc_ops`): **enqueue** (accept or drop a packet), **dequeue** (return the next packet to send, or none yet), **peek**, plus init, reset, destroy, change and dump for configuration. The core calls enqueue in dev_queue_xmit, and dequeue from `qdisc_run()` while the driver queue is running. **A qdisc can reorder (priorities), delay (shaping), or drop (to control latency).**',
      '**Classless** qdiscs have one policy: `pfifo` (a plain FIFO), `fq_codel` (per-flow queues served fairly, with the CoDel algorithm dropping packets that waited too long, a form of **AQM**), `fq` (per-flow pacing, good for TCP servers), `tbf` (a token-bucket shaper). A **classful qdisc** such as `htb` or `prio` contains classes, each with its own child qdisc, and **filters** (`tc filter`, the `cls_*` modules) decide which class a packet goes to. The default for new devices comes from `net.core.default_qdisc`, which is fq_codel on the course machine. There `tc qdisc show` (iproute2 6.1.0) printed `qdisc fq_codel 0: dev enp1s0 root refcnt 2 limit 10240p flows 1024 quantum 1514 target 5ms interval 100ms memory_limit 32Mb ecn drop_batch 64` for the virtual NIC, and `qdisc noqueue 0: dev lo root refcnt 2` for loopback, the docker0 bridge and every veth. Virtual devices that can always "transmit" immediately need no queue: noqueue.',
      'Shaping limits a rate. The classic tool is the **token bucket**: tokens (permission to send bytes) drip into a bucket at the configured **rate**, up to the bucket size (**burst**). **A packet may leave only if the bucket holds at least its length in tokens**, which are then removed. An idle link accumulates a full bucket and may send a burst; a busy link is held to the rate. That is shaping vs policing: shaping delays packets to fit the rate, policing drops them. The program models a token bucket tick by tick; `tc qdisc add dev eth0 root tbf rate 1mbit burst 32kbit latency 50ms` configures the real one.',
    ],
    terms: [
      { term: 'Traffic control (tc)', meaning: 'The Linux subsystem (net/sched) and command for queueing, scheduling, shaping, policing and classifying packets.' },
      { term: 'qdisc', meaning: 'Queueing discipline: the queue and policy attached to a device\'s transmit queue (or ingress).' },
      { term: 'Qdisc_ops', meaning: 'The operations table of a qdisc type: enqueue, dequeue, peek, init, reset, destroy, change, dump.' },
      { term: 'Classless / classful qdisc', meaning: 'One policy for all packets / a tree of classes with child qdiscs and filters.' },
      { term: 'fq_codel', meaning: 'Fair queueing with per-flow queues plus CoDel active queue management. The default on many distributions.' },
      { term: 'noqueue', meaning: 'A "qdisc" that means no queue: packets go straight to the driver (virtual devices).' },
      { term: 'Token bucket', meaning: 'Shaping algorithm: tokens arrive at the rate, are capped at the burst size, and each byte sent spends one token.' },
      { term: 'Shaping vs policing', meaning: 'Shaping delays packets to fit a rate (needs a queue); policing drops or marks packets that exceed it.' },
      { term: 'AQM', meaning: 'Active Queue Management: dropping or ECN-marking early to keep queues short (CoDel, PIE).' },
      { term: 'Handle', meaning: 'A qdisc or class id written major:minor, such as 1: or 1:10.' },
    ],
    lab: { id: 'm13-txpath', props: { qdisc: 'fq_codel', ringFull: true }, caption: 'The qdisc is where packets wait when the driver queue is stopped. Step with **TX ring full** on and see the packet sit in fq_codel until a completion wakes the queue; then choose **noqueue** to see a device without any qdisc.' },
    program: { note: 'A MODEL of a token-bucket shaper in plain C (the idea behind the tbf qdisc), stepped tick by tick: 500 bytes of tokens per tick, a 1500-byte bucket, six packets arriving at ticks 0, 1 and 6. Watch tokens fall when a packet leaves, and packets wait when the head packet does not fit.', code: `#include <stdio.h>

// A user-space MODEL of a token bucket shaper (the idea behind the tbf qdisc),
// not kernel code. Tokens are bytes of permission; they arrive at RATE per
// tick, up to BURST. A packet may leave only when the bucket holds at least
// its length; otherwise it waits in the queue (it is not dropped here).
#define RATE  500            // bytes of tokens added per tick
#define BURST 1500           // bucket size in bytes
#define N 6

int len[N]     = {1000, 1000, 1000, 400, 1500, 200};  // packet sizes in bytes
int arrives[N] = {0, 0, 0, 1, 1, 6};                  // tick at which each is enqueued

int main(void) {
    int tokens = BURST;      // the bucket starts full: an idle link may burst
    int next = 0;            // first packet that has not been sent yet
    for (int tick = 0; tick <= 8 && next < N; tick++) {
        if (tick > 0) {
            tokens += RATE;
            if (tokens > BURST) tokens = BURST;
        }
        printf("tick %d: tokens %4d |", tick, tokens);
        // dequeue in FIFO order while the head packet has arrived and fits
        while (next < N && arrives[next] <= tick && tokens >= len[next]) {
            tokens -= len[next];
            printf(" sent #%d (%d B)", next, len[next]);
            next++;
        }
        int waiting = 0;
        for (int i = next; i < N; i++)
            if (arrives[i] <= tick) waiting++;
        printf(" | %d waiting\\n", waiting);
    }
    return 0;
}
` },
    internals: [
      '**Ops table.** The ops table (Linux 7.0 `include/net/sch_generic.h`, excerpt, not runnable here):\n```\nstruct Qdisc_ops {\n\tstruct Qdisc_ops\t*next;\n\tconst struct Qdisc_class_ops\t*cl_ops;\n\tchar\t\t\tid[IFNAMSIZ];\n\tint\t\t\tpriv_size;\n\tunsigned int\t\tstatic_flags;\n\n\tint \t\t\t(*enqueue)(struct sk_buff *skb,\n\t\t\t\t\t   struct Qdisc *sch,\n\t\t\t\t\t   struct sk_buff **to_free);\n\tstruct sk_buff *\t(*dequeue)(struct Qdisc *);\n\tstruct sk_buff *\t(*peek)(struct Qdisc *);\n\n\tint\t\t\t(*init)(struct Qdisc *sch, struct nlattr *arg,\n\t\t\t\t\tstruct netlink_ext_ack *extack);\n\tvoid\t\t\t(*reset)(struct Qdisc *);\n\tvoid\t\t\t(*destroy)(struct Qdisc *);\n\tint\t\t\t(*change)(struct Qdisc *sch,\n\t\t\t\t\t  struct nlattr *arg,\n\t\t\t\t\t  struct netlink_ext_ack *extack);\n\t…\n\tint\t\t\t(*dump)(struct Qdisc *, struct sk_buff *);\n\t…\n};\n```\nEach qdisc instance is a `struct Qdisc` (384 bytes on the course machine, per BTF) followed by its private data.',
      '**One qdisc per queue.** Multi-queue NICs get the `mq` qdisc at the root, with one child qdisc (default_qdisc) per hardware TX queue, so CPUs sending on different queues do not contend for one qdisc lock. `tc -s qdisc show dev eth0` prints per-qdisc statistics: sent bytes and packets, dropped, overlimits, requeues, and the current backlog.',
      '**Shape (tbf).** tbf in the kernel (`net/sched/sch_tbf.c`) keeps tokens in time units (nanoseconds of transmission at the configured rate) rather than bytes. It refills them from the clock at dequeue time, and uses a watchdog timer to wake up when the head packet will fit. A packet longer than the bucket can never fit, so tbf drops it at enqueue (or segments it if it is a GSO packet). Qdiscs count `qdisc_pkt_len()`, which includes the Ethernet header: a full-size frame is 1514 bytes, not 1500.',
      '**Share fairly (fq_codel).** `sch_fq_codel.c` hashes each packet\'s flow into one of `flows` queues (1024 here) and serves them round-robin by byte quantum (1514: one full frame per turn). In each queue it applies CoDel: if packets have been waiting longer than `target` (5 ms) for at least `interval` (100 ms), it starts dropping (or ECN-marking) at increasing frequency until the delay falls. That keeps latency low under load without tuning.',
      '**Ingress.** Incoming packets can only be policed or redirected, not queued: they have already arrived. The `ingress` or `clsact` qdisc provides a hook in `__netif_receive_skb_core()` where filters and actions run. `act_police` drops excess traffic, `act_mirred` redirects or mirrors to another device, and `act_sample` samples packets to psample (lesson 15).',
    ],
    experiments: [
      'In the program, set BURST to 3000 and predict which packets leave at tick 0.',
      'Set RATE to 1500. Does any packet wait more than one tick?',
      'Add a "dropped" rule: a packet that has waited more than 3 ticks is dropped. This is the idea of a latency limit, as tbf\'s `latency` parameter sets.',
      'On a Linux machine run `tc -s qdisc show dev lo` and `tc -s qdisc show dev <your NIC>` and compare the statistics of noqueue and fq_codel.',
    ],
    debug: {
      brief: 'A shaper configured for "1000 bytes per tick with a 1000-byte burst" drops every full-size packet, although the average rate is well below the limit.',
      code: `#include <stdio.h>

// MODEL of a token bucket (see the lesson program), configured for "1000 bytes
// per tick with a 1000-byte burst". Like the tbf qdisc, a packet bigger than
// the whole bucket can never be sent, so it is dropped at enqueue.
#define RATE  1000
#define BURST 1000
#define N 4

int len[N] = {600, 1500, 400, 1500};    // full-size Ethernet payloads are 1500 bytes

int main(void) {
    int tokens = BURST, sent = 0, dropped = 0;
    for (int i = 0; i < N; i++) {
        if (len[i] > BURST) {
            printf("packet %d (%d B): larger than the bucket, dropped\\n", i, len[i]);
            dropped++;
            continue;
        }
        while (tokens < len[i]) {
            tokens += RATE;
            if (tokens > BURST) tokens = BURST;
        }
        tokens -= len[i];
        printf("packet %d (%d B): sent\\n", i, len[i]);
        sent++;
    }
    printf("sent %d, dropped %d\\n", sent, dropped);
    return 0;
}
`,
      hint: 'What is the largest packet that can ever fit in the bucket?',
      rootCause: 'The bucket can never hold more than BURST = 1000 tokens, so a 1500-byte packet can never be sent. The real tbf drops such packets at enqueue too. Rate is a long-term average; burst must be at least the largest packet (in tc terms, at least MTU plus the link-layer header, and in practice larger: the kernel needs about rate / HZ bytes per timer tick).',
      fix: 'Make the burst at least one maximum packet: `#define BURST 1514` or more (for tc: `burst 10kb` or larger, depending on the rate).',
    },
    quiz: [
      { q: 'Which qdisc did the course machine use on lo, docker0 and the veths?', options: ['fq_codel', 'pfifo_fast', 'noqueue', 'tbf'], answer: 2, explain: '`qdisc noqueue 0: dev lo root refcnt 2` and the same for docker0 and each veth.' },
      { q: 'Token bucket: rate 500 B/tick, burst 1500 B, bucket full, three 1000-byte packets arrive at tick 0. How many leave at tick 0?', options: ['0', '1', '2', '3'], answer: 1, explain: '1500 tokens pay for one 1000-byte packet; 500 remain, not enough for the second.' },
      { q: 'Which qdisc operation does qdisc_run() call to get the next packet for the driver?', options: ['enqueue', 'dequeue', 'peek', 'dump'], answer: 1, explain: 'enqueue is called by dev_queue_xmit; qdisc_run repeatedly calls dequeue and hands the packets to the driver.' },
      { q: 'Why can received traffic not be shaped by a qdisc on the receiving host?', options: ['It can, with fq_codel', 'Ingress packets have already arrived; there is no queue to delay them in, so they can only be policed (dropped) or redirected', 'Because of NAPI', 'tc has no ingress support'], answer: 1, explain: 'The ingress/clsact hook supports filters and actions such as police and mirred, not queueing.' },
    ],
    practical: { task: 'Which sysctl selects the qdisc given to new network devices? (full name with dots)', accept: ['net.core.default_qdisc', 'default_qdisc', '/proc/sys/net/core/default_qdisc'], hint: 'It is under net.core.', explain: '`net.core.default_qdisc` (fq_codel on the course machine).' },
  }),

  /* ------------------------------------------------------------------ 14 */
  L({
    id: 'm13-netns', title: 'Network namespaces',
    summary: 'How one kernel runs many independent network stacks: struct net, what each namespace owns (devices, routes, firewall rules, sockets, sysctls), veth pairs between them, and how containers use them.',
    prerequisites: ['m13-netdev', 'm13-fib'],
    intro: [
      'A **network namespace** is a complete, separate copy of the network stack inside one kernel, like separate flats in one building. Each has its own interfaces (including its own `lo`), its own IP addresses, routing tables and rules, neighbour tables, netfilter rules, sockets and port numbers, its own `/proc/net` and its own `net.*` sysctls. **A process belongs to exactly one network namespace and sees only that one.** Every container (Docker, Kubernetes pods) gets one, which is why two containers can both listen on port 80.',
      'The kernel object is **struct net** (6336 bytes on the course machine, per BTF). Almost every networking object points to its namespace: a device through `dev_net(dev)`, a socket through `sock_net(sk)`. Lookups take the namespace into account, so a route in one namespace is invisible from another. The first namespace, created at boot, is **init_net**. Subsystems create their per-namespace state through **pernet operations**: callbacks that run for every new namespace.',
      'A new namespace starts nearly empty: only a `lo` device, and it is **down**. The program shows this for real: in a new namespace, `if_nameindex()` returns only `lo`, and its flags lack IFF_UP. You create namespaces with `unshare(CLONE_NEWNET)`, with `clone()` for a new process, or with `ip netns add NAME`. You enter one with `setns()` or `ip netns exec NAME cmd`. Creating one needs CAP_SYS_ADMIN, or an unprivileged user namespace created at the same moment. The program tries that; many sandboxes, including container sandboxes, forbid it.',
      'Namespaces are connected with a **veth pair**: two virtual Ethernet devices joined back to back, so a frame sent on one is received on the other. Create a pair, move one end into the namespace (`ip link set veth1 netns blue`), give both ends addresses, and the namespaces can talk. Docker does exactly this. The course machine shows `veth1e5067f@if2: ... master docker0 ... link-netnsid 1`: a veth whose peer is interface 2 in another namespace (the container\'s eth0), identified by the **netnsid** 1, with the host end attached to the docker0 bridge. `ip netns list` printed nothing there, although containers were running. `ip netns` only lists namespaces bind-mounted under `/var/run/netns`; Docker keeps its namespaces alive through the container processes instead. You can still see every process\'s namespace in `/proc/<pid>/ns/net`: on the course machine, `readlink /proc/self/ns/net` printed `net:[4026531833]`, the number identifying the initial namespace.',
    ],
    terms: [
      { term: 'Network namespace', meaning: 'An isolated instance of the network stack: devices, addresses, routes, firewall, sockets, sysctls.' },
      { term: 'struct net', meaning: 'The kernel object representing one network namespace.' },
      { term: 'init_net', meaning: 'The initial network namespace, created at boot.' },
      { term: '`dev_net()` / `sock_net()`', meaning: 'Return the namespace of a device / socket.' },
      { term: 'veth pair', meaning: 'Two virtual Ethernet devices connected back to back, often in different namespaces.' },
      { term: '`unshare(CLONE_NEWNET)`', meaning: 'Moves the calling process into a new network namespace.' },
      { term: '`setns()`', meaning: 'Joins an existing namespace, given a file descriptor of /proc/PID/ns/net or /var/run/netns/NAME.' },
      { term: 'netnsid', meaning: 'A per-namespace id for a peer namespace, shown as link-netnsid in ip link.' },
      { term: 'pernet operations', meaning: 'Init/exit callbacks (`register_pernet_subsys`) that create a subsystem\'s per-namespace state.' },
    ],
    program: { realOnly: true, note: 'A REAL program, not a model: it prints its namespace (/proc/self/ns/net), lists interfaces with their UP/DOWN state, then tries unshare(CLONE_NEWUSER | CLONE_NEWNET). On the course machine (outside a sandbox) it printed `after unshare: net:[4026534071]` and `ifindex 1: lo (DOWN)`. In the course sandbox unshare is usually refused, and the program says so.', code: `// REAL program (not a model): which network namespace am I in, which
// interfaces does it contain, and what does a brand-new namespace contain?
// A new netns needs CAP_SYS_ADMIN, or an unprivileged user namespace created
// at the same time; container sandboxes often forbid both, which this handles.
#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <sched.h>
#include <net/if.h>
#include <sys/ioctl.h>
#include <sys/socket.h>

static void show_ns(const char *when) {
    char link[64];
    ssize_t n = readlink("/proc/self/ns/net", link, sizeof link - 1);
    if (n >= 0) { link[n] = '\\0'; printf("%s: %s\\n", when, link); }
    else printf("%s: readlink /proc/self/ns/net: %s\\n", when, strerror(errno));

    struct if_nameindex *ifs = if_nameindex();     // glibc asks the kernel over rtnetlink
    if (!ifs) { printf("  if_nameindex: %s\\n", strerror(errno)); return; }
    int fd = socket(AF_INET, SOCK_DGRAM, 0);       // any socket works for SIOCGIFFLAGS
    for (struct if_nameindex *i = ifs; i->if_index != 0; i++) {
        struct ifreq ifr;
        memset(&ifr, 0, sizeof ifr);
        snprintf(ifr.ifr_name, IFNAMSIZ, "%s", i->if_name);
        const char *state = "?";
        if (fd >= 0 && ioctl(fd, SIOCGIFFLAGS, &ifr) == 0) state = (ifr.ifr_flags & IFF_UP) ? "UP" : "DOWN";
        printf("  ifindex %u: %s (%s)\\n", i->if_index, i->if_name, state);
    }
    if (fd >= 0) close(fd);
    if_freenameindex(ifs);
}

int main(void) {
    show_ns("before unshare");
    if (unshare(CLONE_NEWUSER | CLONE_NEWNET) != 0) {
        printf("unshare(CLONE_NEWUSER | CLONE_NEWNET) failed: %s\\n", strerror(errno));
        printf("(this environment forbids new namespaces)\\n");
        return 0;
    }
    show_ns("after unshare");
    return 0;
}
` },
    internals: [
      '**Create.** Subsystems keep per-namespace state by registering `struct pernet_operations` with `.init` and `.exit` callbacks (`register_pernet_subsys()` or `register_pernet_device()`). When a namespace is created, every registered `.init` runs for it: IPv4 creates its FIB tables and sysctls, netfilter its hook arrays, loopback its `lo` device. That is why a fresh namespace always has lo.',
      '**Move devices.** A device belongs to exactly one namespace at a time. `ip link set DEV netns NS` calls `dev_change_net_namespace()`, which unregisters the device from the old namespace and registers it in the new one (it may get a new ifindex). Physical NICs can be moved too. When a namespace is destroyed, physical devices are moved back to init_net and virtual ones (veth ends) are deleted.',
      '**Sockets stay.** Sockets are created in the namespace of the creating process and stay there, even if the process later moves. A program can hold sockets in several namespaces at once: that is how a container runtime sets up networking from outside.',
      '**Lifetime.** struct net is reference counted. It lives while any process, bind mount (`/var/run/netns/NAME` from `ip netns add`), open file descriptor of its ns file, or socket keeps it. That is why Docker\'s namespaces vanish from view when the container stops.',
      '**Limits of isolation.** Isolation is not filtering: all namespaces share one kernel, so a kernel bug or resource exhaustion in one can affect all. Sysctls under `net.core` that are not per-namespace remain global, and some resources (conntrack table size limits, memory) are shared.',
      '**Pass the namespace.** Code inside the stack must use the right namespace. For example `ip_route_output_key(net, &fl4)` takes the namespace explicitly, and hook registration (`nf_register_net_hook(net, ops)`) and Generic Netlink families declare whether they are namespace-aware (`netnsok`).',
    ],
    experiments: [
      'After the unshare succeeds (on your own Linux machine), add code that brings lo up with `ioctl(fd, SIOCSIFFLAGS, ...)` (setting IFF_UP) and list again. This works inside the new namespace without real root, because the user namespace gives you CAP_NET_ADMIN there.',
      'Print `/proc/self/net/dev` before and after unshare. The device statistics change with the namespace.',
      'On a Linux machine with root, `ip netns add blue; ip netns exec blue ip link` shows only lo DOWN, exactly like the program. Remove it with `ip netns del blue`.',
    ],
    debug: {
      brief: 'A script creates namespace "blue", moves one end of a veth pair into it and gives both ends addresses (10.9.0.1/24 on the host, 10.9.0.2/24 in blue). `ip netns exec blue ping 10.9.0.1` fails with "Network is unreachable", and pinging 10.9.0.2 from the host gets no reply.',
      hint: 'List the devices inside blue with their state. What state does a device have when it has just been moved into a namespace? And what about lo?',
      rootCause: 'Interfaces are down after `ip link set veth1 netns blue` (moving re-registers the device, and it does not keep its UP flag), and nobody brought veth1 up inside blue. A down interface installs no connected route, hence "Network is unreachable". (lo in blue is also down, which breaks anything that talks to 127.0.0.1 inside it.)',
      fix: 'Bring the interfaces up inside the namespace: `ip netns exec blue ip link set veth1 up` and `ip netns exec blue ip link set lo up` (and the host end with `ip link set veth0 up`).',
    },
    quiz: [
      { q: 'What does a brand-new network namespace contain?', options: ['A copy of all host interfaces', 'Only lo, and it is down', 'Nothing at all', 'lo (up) and eth0'], answer: 1, explain: 'Loopback\'s pernet init creates lo in every namespace; it starts down.' },
      { q: 'Two containers both bind TCP port 80. Why is there no conflict?', options: ['They use different kernels', 'Each has its own network namespace with its own port space', 'Ports are per process', 'One gets port 81'], answer: 1, explain: 'Socket lookups are per namespace.' },
      { q: 'Docker containers are running, but `ip netns list` is empty. Why?', options: ['Docker does not use namespaces', 'ip netns only lists namespaces bind-mounted in /var/run/netns', 'You need root to list them', 'They are in a different kernel'], answer: 1, explain: 'Docker keeps namespaces alive through processes, not bind mounts; /proc/PID/ns/net still shows them.' },
      { q: 'How do two namespaces typically exchange packets?', options: ['Through shared memory', 'Through a veth pair (often via a bridge)', 'They cannot', 'Through the loopback device'], answer: 1, explain: 'A veth pair with one end in each namespace, as docker0 + veth shows.' },
    ],
    practical: { task: 'Which flag do you pass to unshare() or clone() to create a new network namespace? (the macro name)', accept: ['clone_newnet', 'clone_newnet | clone_newuser'], hint: 'CLONE_NEW...', explain: '`CLONE_NEWNET`. Combined with CLONE_NEWUSER it can be done without root where the system allows unprivileged user namespaces.' },
  }),

  /* ------------------------------------------------------------------ 15 */
  L({
    id: 'm13-genl', title: 'Generic Netlink and psample',
    summary: 'How user space and the kernel exchange structured messages over netlink. Generic Netlink multiplexes many families with dynamic ids, resolved through the nlctrl controller, and psample uses it to deliver sampled packets (sFlow) to user space.',
    prerequisites: ['m13-netsrc', 'm13-qdisc', 'm3-struct'],
    intro: [
      '**Netlink** is a socket family (`AF_NETLINK`) for messages between user space and the kernel. Instead of ioctls with fixed binary structs, a program sends messages made of a header and **attributes** in TLV form (type, length, value). Each attribute says its own length, so readers can skip what they do not know. The kernel replies or broadcasts events the same way. `ip` talks to the kernel like this: it uses `NETLINK_ROUTE` (rtnetlink) to read and change links, addresses and routes. Messages start with a 16-byte header, struct nlmsghdr: length, type, flags, sequence number, port id.',
      'There are only 32 netlink protocol numbers, far too few for every subsystem. So **Generic Netlink** (`NETLINK_GENERIC`) multiplexes many **families** over one protocol. A family has a name (`"psample"`, `"ethtool"`, `"devlink"`, `"nlctrl"`…), commands, attributes and multicast groups; each **multicast group** is a channel that sockets can join. A family gets a numeric **family id** when it registers. **Ids are assigned dynamically, so a program must look them up first.** It asks the **controller** family, nlctrl (fixed id `GENL_ID_CTRL`, 0x10), "what is the id of psample?" with `CTRL_CMD_GETFAMILY`. After the netlink header comes a 4-byte `struct genlmsghdr` (command, version, reserved), then attributes.',
      'The program does this resolution for real, by hand, the way libnl\'s `genl_ctrl_resolve()` or the `genl` tool does. On the course machine it printed `nlctrl   id 0x10 group "notify" id 16`, `psample  id 0x29 group "config" id 22 group "packets" id 23`, and `nosuch   not registered here (error -2)` (-ENOENT). For comparison, `genl ctrl get name psample` (iproute2 6.1.0) printed `ID: 0x29  Version: 0x1 ... multicast groups: #1: ID-0x16 name: config #2: ID-0x17 name: packets`. Another machine will likely print other ids.',
      '**psample** (`net/psample/psample.c`) is a tiny Generic Netlink family for **packet sampling**. Kernel code that samples a packet (the tc `sample` action, or a switch driver whose ASIC samples 1 in N packets in hardware) calls `psample_sample_packet(group, skb, sample_rate, &md)`. psample builds a message with the packet\'s first bytes (`PSAMPLE_ATTR_DATA`), the original size, input and output ifindex, the sample rate and group, and multicasts it to the `packets` group. A user-space agent such as **hsflowd** subscribes and exports **sFlow** records to a collector. This is the path SONiC uses for sFlow on hardware switches: the ASIC samples, the vendor driver calls psample, and hsflowd in the sflow container reads the "packets" multicast group. On a plain server you can drive the same path with `tc filter add dev eth0 ingress matchall action sample rate 100 group 1`.',
    ],
    terms: [
      { term: 'Netlink', meaning: 'AF_NETLINK sockets: message-based communication between user space and kernel subsystems.' },
      { term: 'rtnetlink', meaning: 'NETLINK_ROUTE: links, addresses, routes, neighbours, qdiscs. What iproute2 uses.' },
      { term: 'struct nlmsghdr', meaning: 'The 16-byte netlink header: nlmsg_len, nlmsg_type, nlmsg_flags, nlmsg_seq, nlmsg_pid.' },
      { term: 'Attribute (nlattr)', meaning: 'A TLV item: 2-byte length, 2-byte type, value padded to 4 bytes (NLA_ALIGN). Can nest.' },
      { term: 'Generic Netlink', meaning: 'NETLINK_GENERIC: carries many named families with dynamically assigned ids.' },
      { term: 'Family', meaning: 'A Generic Netlink service: name, version, commands, attribute policy, multicast groups.' },
      { term: 'nlctrl', meaning: 'The controller family (id 0x10) that resolves family names to ids and lists their groups.' },
      { term: 'Multicast group', meaning: 'A netlink broadcast channel. Sockets join it to receive events.' },
      { term: 'psample', meaning: 'Generic Netlink family that delivers sampled packets with metadata to user space.' },
      { term: 'sFlow', meaning: 'A standard for exporting 1-in-N packet samples and counters from network devices to a collector.' },
    ],
    program: { realOnly: true, note: 'A REAL program: it opens an AF_NETLINK/NETLINK_GENERIC socket and asks nlctrl for three families by name, parsing the reply\'s attributes by hand (including the nested multicast-group list). Whether psample appears depends on the kernel the sandbox runs on (psample is a module, loaded on demand). Step through resolve() and watch nla_len and the alignment arithmetic.', code: `// REAL program (not a model): ask the Generic Netlink controller ("nlctrl")
// for the numeric id and multicast groups of a family, by name. This is the
// first thing every genl user does (libnl's genl_ctrl_resolve, \`genl ctrl get\`).
// Family ids are assigned when the family registers, so they differ between machines.
#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <linux/netlink.h>
#include <linux/genetlink.h>

struct req { struct nlmsghdr n; struct genlmsghdr g; char buf[64]; };

static void resolve(int fd, const char *family) {
    struct req r;
    memset(&r, 0, sizeof r);
    r.n.nlmsg_type  = GENL_ID_CTRL;               // the controller has a fixed id (0x10)
    r.n.nlmsg_flags = NLM_F_REQUEST;
    r.n.nlmsg_seq   = 1;
    r.g.cmd     = CTRL_CMD_GETFAMILY;
    r.g.version = 1;
    // one attribute: CTRL_ATTR_FAMILY_NAME = "family\\0"
    struct nlattr *a = (struct nlattr *)r.buf;
    a->nla_type = CTRL_ATTR_FAMILY_NAME;
    a->nla_len  = (unsigned short)(NLA_HDRLEN + strlen(family) + 1);
    memcpy((char *)a + NLA_HDRLEN, family, strlen(family) + 1);
    r.n.nlmsg_len = NLMSG_LENGTH(GENL_HDRLEN) + NLA_ALIGN(a->nla_len);

    struct sockaddr_nl kernel = { .nl_family = AF_NETLINK };   // nl_pid 0 = the kernel
    if (sendto(fd, &r, r.n.nlmsg_len, 0, (struct sockaddr *)&kernel, sizeof kernel) < 0) { perror("sendto"); return; }

    static char resp[8192];
    ssize_t len = recv(fd, resp, sizeof resp, 0);
    if (len < 0) { perror("recv"); return; }
    struct nlmsghdr *h = (struct nlmsghdr *)resp;
    if (h->nlmsg_type == NLMSG_ERROR) {
        struct nlmsgerr *e = NLMSG_DATA(h);
        printf("%-8s not registered here (error %d)\\n", family, e->error);
        return;
    }
    // walk the attributes after the genl header
    char *p = (char *)NLMSG_DATA(h) + GENL_HDRLEN;
    int left = (int)(h->nlmsg_len - NLMSG_LENGTH(GENL_HDRLEN));
    printf("%-8s", family);
    while (left >= NLA_HDRLEN) {
        struct nlattr *at = (struct nlattr *)p;
        if (at->nla_len < NLA_HDRLEN || at->nla_len > left) break;
        char *val = p + NLA_HDRLEN;
        if (at->nla_type == CTRL_ATTR_FAMILY_ID)
            printf(" id 0x%x", *(unsigned short *)val);
        if (at->nla_type == CTRL_ATTR_MCAST_GROUPS) {          // nested: list of groups
            char *g = val; int glen = at->nla_len - NLA_HDRLEN;
            while (glen >= NLA_HDRLEN) {
                struct nlattr *grp = (struct nlattr *)g;
                char *q = g + NLA_HDRLEN; int qlen = grp->nla_len - NLA_HDRLEN;
                const char *name = "?"; unsigned int id = 0;
                while (qlen >= NLA_HDRLEN) {
                    struct nlattr *f = (struct nlattr *)q;
                    if (f->nla_type == CTRL_ATTR_MCAST_GRP_NAME) name = q + NLA_HDRLEN;
                    if (f->nla_type == CTRL_ATTR_MCAST_GRP_ID) id = *(unsigned int *)(q + NLA_HDRLEN);
                    qlen -= NLA_ALIGN(f->nla_len); q += NLA_ALIGN(f->nla_len);
                }
                printf(" group \\"%s\\" id %u", name, id);
                glen -= NLA_ALIGN(grp->nla_len); g += NLA_ALIGN(grp->nla_len);
            }
        }
        left -= NLA_ALIGN(at->nla_len);
        p += NLA_ALIGN(at->nla_len);
    }
    printf("\\n");
}

int main(void) {
    int fd = socket(AF_NETLINK, SOCK_RAW, NETLINK_GENERIC);
    if (fd < 0) { perror("socket(AF_NETLINK)"); return 0; }
    resolve(fd, "nlctrl");       // the controller describes itself
    resolve(fd, "psample");      // present only if the psample module is loaded
    resolve(fd, "nosuch");       // an unknown name gets an error reply
    close(fd);
    return 0;
}
` },
    internals: [
      '**Register.** The kernel side registers a `struct genl_family` (Linux 7.0 `include/net/genetlink.h`, excerpt, not runnable here; 160 bytes per BTF):\n```\nstruct genl_family {\n\tunsigned int\t\thdrsize;\n\tchar\t\t\tname[GENL_NAMSIZ];\n\tunsigned int\t\tversion;\n\tunsigned int\t\tmaxattr;\n\tu8\t\t\tnetnsok:1;\n\tu8\t\t\tparallel_ops:1;\n\tu8\t\t\tn_ops;\n\tu8\t\t\tn_small_ops;\n\tu8\t\t\tn_split_ops;\n\tu8\t\t\tn_mcgrps;\n\tu8\t\t\tresv_start_op;\n\tconst struct nla_policy *policy;\n\t…\n\tconst struct genl_ops *\tops;\n\tconst struct genl_small_ops *small_ops;\n\tconst struct genl_split_ops *split_ops;\n\tconst struct genl_multicast_group *mcgrps;\n\tstruct module\t\t*module;\n\t…\n\tint\t\t\tid;\n\tunsigned int\t\tmcgrp_offset;\n\t…\n};\n```\n`genl_register_family(&fam)` assigns `id`; multicast group ids are `mcgrp_offset + index`.',
      '**Sample.** psample\'s kernel API (`include/net/psample.h`, not runnable here):\n```\nstruct psample_metadata {\n\tu32 trunc_size;\n\tint in_ifindex;\n\tint out_ifindex;\n\tu16 out_tc;\n\tu64 out_tc_occ;\t/* bytes */\n\tu64 latency;\t/* nanoseconds */\n\tu8 out_tc_valid:1,\n\t   out_tc_occ_valid:1,\n\t   latency_valid:1,\n\t   rate_as_probability:1,\n\t   unused:4;\n\tconst u8 *user_cookie;\n\tu32 user_cookie_len;\n};\n\nvoid psample_sample_packet(struct psample_group *group,\n\t\t\t   const struct sk_buff *skb, u32 sample_rate,\n\t\t\t   const struct psample_metadata *md);\n```\nGroups are obtained with `psample_group_get(net, group_num)`.',
      '**Attributes.** The UAPI (`include/uapi/linux/psample.h`) defines the attributes user space reads: `PSAMPLE_ATTR_IIFINDEX, PSAMPLE_ATTR_OIFINDEX, PSAMPLE_ATTR_ORIGSIZE, PSAMPLE_ATTR_SAMPLE_GROUP, PSAMPLE_ATTR_GROUP_SEQ, PSAMPLE_ATTR_SAMPLE_RATE, PSAMPLE_ATTR_DATA, PSAMPLE_ATTR_GROUP_REFCOUNT, PSAMPLE_ATTR_TUNNEL, ...` and newer ones such as `PSAMPLE_ATTR_OUT_TC`, `PSAMPLE_ATTR_LATENCY` and `PSAMPLE_ATTR_TIMESTAMP`. The commands are `PSAMPLE_CMD_SAMPLE, PSAMPLE_CMD_GET_GROUP, PSAMPLE_CMD_NEW_GROUP, PSAMPLE_CMD_DEL_GROUP`.',
      '**Align.** Every netlink message and attribute is padded to 4 bytes (`NLMSG_ALIGN`, `NLA_ALIGN`). `NLMSG_LENGTH(GENL_HDRLEN)` is 16 + 4 = 20. An attribute holding "psample\\0" (8 bytes) has nla_len = 4 + 8 = 12. The total length in nlmsg_len must include every attribute: forgetting that is the bug in the debug challenge.',
      '**Receive samples.** A collector opens a NETLINK_GENERIC socket, resolves psample, joins the "packets" group with `setsockopt(fd, SOL_NETLINK, NETLINK_ADD_MEMBERSHIP, &group_id, sizeof group_id)`, and reads PSAMPLE_CMD_SAMPLE messages. Netlink multicast is lossy under load: if the socket buffer is full, the kernel drops messages and the reader gets ENOBUFS, which an sFlow agent must tolerate.',
      '**Specs.** Kernel developers increasingly describe families in YAML specs (`Documentation/netlink/specs/`), from which C code and Python clients can be generated. The `netdev` and `dpll` families listed on the course machine are defined this way.',
    ],
    experiments: [
      'Add `resolve(fd, "ethtool")` and `resolve(fd, "devlink")`. Which multicast groups do they have?',
      'Remove the `+ 1` that includes the terminating NUL in nla_len and see whether the kernel still finds the family (it validates the attribute as a NUL-terminated string).',
      'Join the psample "packets" group (NETLINK_ADD_MEMBERSHIP with the id you resolved) and wait for messages. Nothing arrives unless something samples: on your own machine, with root, add a tc sample action on lo and ping.',
    ],
    debug: {
      brief: 'A program that resolves Generic Netlink families by name says even nlctrl, the controller itself, is "not registered here (error -22)".',
      code: `// REAL program: resolve a Generic Netlink family name to its id.
#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <linux/netlink.h>
#include <linux/genetlink.h>

struct req { struct nlmsghdr n; struct genlmsghdr g; char buf[64]; };

static void resolve(int fd, const char *family) {
    struct req r;
    memset(&r, 0, sizeof r);
    r.n.nlmsg_type  = GENL_ID_CTRL;               // the controller has a fixed id (0x10)
    r.n.nlmsg_flags = NLM_F_REQUEST;
    r.n.nlmsg_seq   = 1;
    r.g.cmd     = CTRL_CMD_GETFAMILY;
    r.g.version = 1;
    // one attribute: CTRL_ATTR_FAMILY_NAME = "family\\0"
    struct nlattr *a = (struct nlattr *)r.buf;
    a->nla_type = CTRL_ATTR_FAMILY_NAME;
    a->nla_len  = (unsigned short)(NLA_HDRLEN + strlen(family) + 1);
    memcpy((char *)a + NLA_HDRLEN, family, strlen(family) + 1);
    r.n.nlmsg_len = NLMSG_LENGTH(GENL_HDRLEN);       // netlink header + genl header

    struct sockaddr_nl kernel = { .nl_family = AF_NETLINK };   // nl_pid 0 = the kernel
    if (sendto(fd, &r, r.n.nlmsg_len, 0, (struct sockaddr *)&kernel, sizeof kernel) < 0) { perror("sendto"); return; }

    static char resp[8192];
    ssize_t len = recv(fd, resp, sizeof resp, 0);
    if (len < 0) { perror("recv"); return; }
    struct nlmsghdr *h = (struct nlmsghdr *)resp;
    if (h->nlmsg_type == NLMSG_ERROR) {
        struct nlmsgerr *e = NLMSG_DATA(h);
        printf("%-8s not registered here (error %d)\\n", family, e->error);
        return;
    }
    // walk the attributes after the genl header
    char *p = (char *)NLMSG_DATA(h) + GENL_HDRLEN;
    int left = (int)(h->nlmsg_len - NLMSG_LENGTH(GENL_HDRLEN));
    printf("%-8s", family);
    while (left >= NLA_HDRLEN) {
        struct nlattr *at = (struct nlattr *)p;
        if (at->nla_len < NLA_HDRLEN || at->nla_len > left) break;
        char *val = p + NLA_HDRLEN;
        if (at->nla_type == CTRL_ATTR_FAMILY_ID)
            printf(" id 0x%x", *(unsigned short *)val);
        if (at->nla_type == CTRL_ATTR_MCAST_GROUPS) {          // nested: list of groups
            char *g = val; int glen = at->nla_len - NLA_HDRLEN;
            while (glen >= NLA_HDRLEN) {
                struct nlattr *grp = (struct nlattr *)g;
                char *q = g + NLA_HDRLEN; int qlen = grp->nla_len - NLA_HDRLEN;
                const char *name = "?"; unsigned int id = 0;
                while (qlen >= NLA_HDRLEN) {
                    struct nlattr *f = (struct nlattr *)q;
                    if (f->nla_type == CTRL_ATTR_MCAST_GRP_NAME) name = q + NLA_HDRLEN;
                    if (f->nla_type == CTRL_ATTR_MCAST_GRP_ID) id = *(unsigned int *)(q + NLA_HDRLEN);
                    qlen -= NLA_ALIGN(f->nla_len); q += NLA_ALIGN(f->nla_len);
                }
                printf(" group \\"%s\\" id %u", name, id);
                glen -= NLA_ALIGN(grp->nla_len); g += NLA_ALIGN(grp->nla_len);
            }
        }
        left -= NLA_ALIGN(at->nla_len);
        p += NLA_ALIGN(at->nla_len);
    }
    printf("\\n");
}

int main(void) {
    int fd = socket(AF_NETLINK, SOCK_RAW, NETLINK_GENERIC);
    if (fd < 0) { perror("socket(AF_NETLINK)"); return 0; }
    resolve(fd, "nlctrl");       // the controller itself is always registered
    close(fd);
    return 0;
}
`, realOnly: true,
      hint: 'Compare nlmsg_len with the bytes the request really contains. Does the kernel see the CTRL_ATTR_FAMILY_NAME attribute?',
      rootCause: 'nlmsg_len covers only the netlink and genl headers, so the kernel ignores the attribute after them. A GETFAMILY request with neither a name nor an id is invalid, and the controller answers with an NLMSG_ERROR carrying -EINVAL (-22).',
      fix: 'Include the attribute in the length: `r.n.nlmsg_len = NLMSG_LENGTH(GENL_HDRLEN) + NLA_ALIGN(a->nla_len);` (libraries such as libnl and libmnl track the length for you as you add attributes).',
    },
    quiz: [
      { q: 'Why does a Generic Netlink program first query nlctrl?', options: ['To authenticate', 'Family ids are assigned dynamically, so the name must be resolved to the current id', 'nlctrl forwards all messages', 'To open the socket'], answer: 1, explain: 'Only nlctrl has a fixed id (GENL_ID_CTRL, 0x10). Others get theirs at registration.' },
      { q: 'An attribute carries the 8-byte string "psample\\0". What is its nla_len?', options: ['8', '10', '12', '16'], answer: 2, explain: 'nla_len = header (4) + payload (8) = 12. Padding to 4 adds nothing here.' },
      { q: 'Who calls psample_sample_packet() on a hardware switch?', options: ['hsflowd', 'The switch ASIC driver (or the tc sample action), in the kernel', 'The collector', 'iptables'], answer: 1, explain: 'Kernel code that sampled the packet calls it; user space only receives.' },
      { q: 'To receive sampled packets, what does a user-space agent do with the "packets" group?', options: ['Sends to it', 'Joins it with NETLINK_ADD_MEMBERSHIP and reads multicast messages', 'Creates it', 'Nothing: samples are written to a file'], answer: 1, explain: 'psample multicasts each sample to the group; subscribers receive copies.' },
    ],
    practical: { task: 'What is the fixed Generic Netlink family id of the controller nlctrl (GENL_ID_CTRL)? Answer in hex or decimal.', accept: ['0x10', '16', '0x0010'], hint: 'The program printed it on the first line.', explain: 'GENL_ID_CTRL is 0x10 (16); the program and `genl ctrl get name nlctrl` both show it.' },
  }),

  /* ------------------------------------------------------------------ 16 */
  L({
    id: 'm13-offload', title: 'GRO, GSO, TSO and checksum offload',
    summary: 'How Linux processes fewer, bigger packets: TSO and GSO cut one large TCP skb into MSS-sized segments at the last moment (in the NIC or in software), GRO merges received segments, and checksum offload moves the Internet checksum into the NIC.',
    prerequisites: ['m13-nonlinear', 'm13-napi', 'm13-tx'],
    intro: [
      'Most of the cost of networking is per packet, not per byte: every packet goes through routing, netfilter, queueing and the driver. A 1500-byte MTU means about 830 000 packets per second for 10 Gbit/s. **The answer is to let the stack handle big packets and cut or join them only at the edge**, where it is cheap: ship one container instead of forty parcels, and unpack it at the port. Linux has four mechanisms for this.',
      '**TSO** (TCP Segmentation Offload): TCP builds one skb with up to 64 KB of payload (more with BIG TCP) and sets `skb_shinfo(skb)->gso_size` to the MSS. The skb passes through IP, netfilter and the qdisc **once**. The NIC receives it and cuts it into MSS-sized segments, copying the headers to each and fixing the sequence numbers, IP ids, lengths and checksums. **GSO** (Generic Segmentation Offload) is the software fallback: if the device cannot do TSO, the core segments the big skb in `skb_gso_segment()` just before the driver. Either way, everything above the driver ran once instead of 40 times.',
      '**GRO** (Generic Receive Offload) is the reverse, in software. In the NAPI poll, `napi_gro_receive()` compares each incoming segment with segments of the same flow held from the same poll. If they are consecutive, it merges them into one skb (payload as page fragments), and one merged skb goes up through IP and TCP. GRO keeps enough header information to re-segment exactly, so a router can forward a GRO packet and GSO will cut it back into the original segments. (**LRO**, an older hardware merge, loses that information and is turned off when forwarding.)',
      '**Checksum offload**: IPv4 headers, TCP and UDP carry an **Internet checksum** (a one\'s-complement sum, RFC 1071). Computing it touches every byte. The skb\'s checksum state, ip_summed, says who does it. On transmit, the stack can leave the TCP/UDP checksum for the NIC: the skb is marked **CHECKSUM_PARTIAL**, with `csum_start` and `csum_offset` telling the NIC where to sum from and where to store the result. On receive, a NIC can verify checksums and mark the skb **CHECKSUM_UNNECESSARY**, or deliver the raw sum of the packet in `skb->csum` as **CHECKSUM_COMPLETE**, from which the stack checks any header cheaply. **CHECKSUM_NONE** means nothing was done and software must check. You can see what a device offers with `ethtool -k` (ethtool 6.7). For `lo` on the course machine it printed, among others: `rx-checksumming: on [fixed]`, `tx-checksumming: on`, `scatter-gather: on`, `tcp-segmentation-offload: on`, `generic-segmentation-offload: on`, `generic-receive-offload: on`, `large-receive-offload: off [fixed]`. And `ip -d link show lo` printed `gso_max_size 65536 gso_max_segs 65535 tso_max_size 524280 tso_max_segs 65535 gro_max_size 65536`. Loopback "offloads" everything because it never puts bits on a wire.',
    ],
    terms: [
      { term: 'MSS', meaning: 'Maximum Segment Size: the most TCP payload per segment, typically 1460 for MTU 1500, or 1448 with TCP timestamps.' },
      { term: 'TSO', meaning: 'TCP Segmentation Offload: the NIC cuts a large TCP skb into MSS-sized segments.' },
      { term: 'GSO', meaning: 'Generic Segmentation Offload: the same cut done in software just before the driver, for any device.' },
      { term: '`gso_size` / `gso_segs` / `gso_type`', meaning: 'skb_shared_info fields: segment payload size, number of segments, protocol (SKB_GSO_TCPV4…).' },
      { term: 'GRO', meaning: 'Generic Receive Offload: merge consecutive received segments of a flow into one skb in the NAPI poll.' },
      { term: 'LRO', meaning: 'Large Receive Offload: hardware merging that cannot be exactly reversed. Disabled when forwarding.' },
      { term: 'Internet checksum', meaning: 'One\'s-complement sum of 16-bit words (RFC 1071), used by IPv4, TCP, UDP, ICMP.' },
      { term: 'ip_summed', meaning: 'skb checksum state: CHECKSUM_NONE 0, UNNECESSARY 1, COMPLETE 2, PARTIAL 3.' },
      { term: 'CHECKSUM_PARTIAL', meaning: 'Transmit: the checksum field holds only the pseudo-header sum. The device must finish it from csum_start and store it at csum_offset.' },
      { term: 'BIG TCP', meaning: 'Allowing GSO/GRO packets larger than 64 KB where the device supports it (tso_max_size).' },
    ],
    lab: { id: 'm13-gso', caption: 'Set the payload and MSS and step the cut: each segment gets its own copy of the 52 bytes of headers, its own sequence number, IP id and total length; only the last keeps PSH. Switch to **GRO** to watch segments being merged back into one skb. Compare the "bytes on the wire" with the payload to see the header overhead.' },
    program: { realOnly: true, note: 'A user-space MODEL of TCP segmentation (what skb_gso_segment does in software and a NIC does for TSO) and the RFC 1071 checksum. Step through segment() for the 4000-byte example and watch seq, ip_id and tot_len per segment; then step csum() and see the carry folding. A header with a correct checksum sums to 0 when checked again.', code: `// A user-space MODEL of TCP segmentation (what GSO does in software and TSO
// does in the NIC), plus the Internet checksum. Not kernel code. One large
// "super-packet" with gso_size = MSS is cut into MSS-sized segments; each gets
// a copy of the headers with its own sequence number, IP id and lengths.
#include <stdio.h>
#include <stdint.h>
#include <string.h>

struct seg { uint32_t seq; uint16_t ip_id, ip_tot_len, payload; int psh; };

// RFC 1071 Internet checksum: one's-complement sum of 16-bit words
uint16_t csum(const uint8_t *p, size_t n) {
    uint32_t sum = 0;
    for (size_t i = 0; i + 1 < n; i += 2) sum += (uint32_t)(p[i] << 8 | p[i + 1]);
    if (n & 1) sum += (uint32_t)p[n - 1] << 8;
    while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);     // fold the carries back in
    return (uint16_t)~sum;
}

int segment(uint32_t seq, uint16_t ip_id, unsigned int payload, unsigned int mss, struct seg *out) {
    int n = 0;
    for (unsigned int off = 0; off < payload; off += mss) {
        unsigned int len = payload - off < mss ? payload - off : mss;
        out[n].seq = seq + off;                  // TCP: sequence number advances by bytes
        out[n].ip_id = (uint16_t)(ip_id + n);    // IPv4: id increments per segment
        out[n].payload = (uint16_t)len;
        out[n].ip_tot_len = (uint16_t)(20 + 32 + len);  // IPv4 20 + TCP 32 (with timestamps)
        out[n].psh = off + len == payload;       // PSH (and FIN) only on the last one
        n++;
    }
    return n;
}

int main(void) {
    // the stack built ONE skb with 4000 bytes of payload; gso_size = 1448
    // (MSS for MTU 1500 with TCP timestamps: 1500 - 20 - 20 - 12)
    struct seg s[8];
    int n = segment(1000, 0x1c46, 4000, 1448, s);
    printf("one 4000-byte super-packet, gso_size 1448 -> %d segments on the wire\\n", n);
    for (int i = 0; i < n; i++)
        printf("  seg %d: seq %u..%u  payload %4u  ip.id 0x%04x  ip.tot_len %4u%s\\n", i,
               s[i].seq, s[i].seq + s[i].payload - 1, s[i].payload, s[i].ip_id, s[i].ip_tot_len,
               s[i].psh ? "  PSH" : "");

    // each segment needs its own checksums: computed here in software, or by the
    // NIC when the skb is CHECKSUM_PARTIAL (the stack leaves csum_start/csum_offset)
    uint8_t ip[20] = { 0x45, 0x00, 0x05, 0xdc, 0x1c, 0x46, 0x40, 0x00, 0x40, 0x06,
                       0x00, 0x00, 0xac, 0x10, 0x0a, 0x63, 0xac, 0x10, 0x0a, 0x0c };
    uint16_t c = csum(ip, sizeof ip);
    ip[10] = (uint8_t)(c >> 8); ip[11] = (uint8_t)c;
    printf("IPv4 header checksum: 0x%04x; re-checking the filled header gives 0x%04x\\n", c, csum(ip, sizeof ip));
    return 0;
}
` },
    internals: [
      '**Fields.** In Linux 7.0 (not runnable here) `ip_summed` is a 2-bit field in sk_buff with `#define CHECKSUM_NONE 0`, `CHECKSUM_UNNECESSARY 1`, `CHECKSUM_COMPLETE 2`, `CHECKSUM_PARTIAL 3`. `csum` shares a union with `{ __u16 csum_start; __u16 csum_offset; }`, and skb_shared_info has `unsigned short gso_size; unsigned short gso_segs; ... unsigned int gso_type;`. A GSO skb is usually nonlinear: headers in the head, payload in page frags (lesson 4).',
      '**Decide.** `validate_xmit_skb()` → `netif_needs_gso(skb, features)` compares `skb_shinfo(skb)->gso_type` with the device\'s `features` (NETIF_F_TSO, NETIF_F_TSO6, NETIF_F_GSO_UDP_L4…). If the device cannot do it, `skb_gso_segment()` calls the protocol\'s `gso_segment` callback (`tcp4_gso_segment` → `tcp_gso_segment` → `skb_segment`), which returns a list of skbs, each a full packet. Similarly, `skb_csum_hwoffload_help()` computes a PARTIAL checksum in software (`skb_checksum_help`) when the device cannot.',
      '**Merge (GRO).** Each napi_struct has GRO hash buckets (`GRO_HASH_BUCKETS` is 8 in 7.0). `dev_gro_receive()` asks the protocol `gro_receive` callbacks (inet → tcp4) whether the new segment belongs to a held flow: same addresses, ports, consecutive sequence, compatible flags and options. Merged skbs are flushed at the end of the NAPI poll, when a flow sends a segment with PSH, when the merged size would exceed `gro_max_size` (65536 on lo here), or when a non-matching segment arrives. The result is marked with gso_size so it can be re-segmented when forwarded.',
      '**Beyond TCP.** UDP GSO (`UDP_SEGMENT` socket option, used by QUIC), tunnels (VXLAN and GRE GSO types, segmenting inner and outer headers), and "partial" GSO, where the NIC handles part of the work. On transmit `sk_setup_caps()` decides per socket whether to build large skbs, based on the route\'s device features.',
      '**Checksum arithmetic.** The one\'s-complement sum is commutative and can be updated incrementally (RFC 1624). That is why routers adjust the IPv4 checksum after decrementing TTL with `csum_replace2()` instead of recomputing it, and why CHECKSUM_COMPLETE (one sum over the whole packet) lets every layer verify its part by subtracting the bytes before it.',
      '**Trust.** Hardware checksum offload trades CPU for trust: a buggy NIC or driver can mark corrupted packets CHECKSUM_UNNECESSARY. `ethtool -K eth0 rx off` disables it for debugging. tcpdump on the sender often shows "incorrect" TCP checksums simply because the NIC fills them in after the capture point.',
    ],
    experiments: [
      'In the program, change the payload to 65000 and the MSS to 1448. How many segments, and what is the last segment\'s size? Check with the lab.',
      'Change the IP header bytes (for example TTL 0x40 to 0x3f), recompute, and confirm that re-checking still gives 0x0000.',
      'Make segment() use a 20-byte TCP header (no timestamps) with MSS 1460. Is the IP total length of a full segment still 1500?',
      'In the lab, set MSS 536 and payload 16000 and compare the header copies and wire bytes with MSS 8948 (jumbo frames).',
    ],
    debug: {
      brief: 'A forwarding function updates a header (TTL 64 → 63) and recomputes the IPv4 checksum, but every receiver rejects the packet: re-checking the header gives 0xac46 instead of 0x0000.',
      code: `// MODEL: fill in the checksum of an IPv4 header in software (see the lesson program).
#include <stdio.h>
#include <stdint.h>
#include <stddef.h>

uint16_t csum(const uint8_t *p, size_t n) {
    uint32_t sum = 0;
    for (size_t i = 0; i + 1 < n; i += 2) sum += (uint32_t)(p[i] << 8 | p[i + 1]);
    while (sum >> 16) sum = (sum & 0xffff) + (sum >> 16);
    return (uint16_t)~sum;
}

int main(void) {
    // a header that was forwarded: TTL went from 64 to 63, the old checksum is still in it
    uint8_t ip[20] = { 0x45, 0x00, 0x05, 0xdc, 0x1c, 0x46, 0x40, 0x00, 0x3f, 0x06,
                       0xac, 0x46, 0xac, 0x10, 0x0a, 0x63, 0xac, 0x10, 0x0a, 0x0c };
    uint16_t c = csum(ip, sizeof ip);                 // recompute over the header...
    ip[10] = (uint8_t)(c >> 8); ip[11] = (uint8_t)c;  // ...and store it
    printf("stored checksum 0x%04x\\n", c);
    printf("receiver's check over the header: 0x%04x (must be 0x0000)\\n", csum(ip, sizeof ip));
    return 0;
}
`, realOnly: true,
      hint: 'What value is in the checksum field (bytes 10 and 11) while csum() runs over the header?',
      rootCause: 'The checksum is defined over the header with its checksum field set to zero. Here the old checksum (0xac46) is still in bytes 10-11 while summing, so the new value is wrong.',
      fix: 'Zero the field before computing: `ip[10] = ip[11] = 0; c = csum(ip, 20);` then store it. In the kernel, `ip_send_check()` does `iph->check = 0; iph->check = ip_fast_csum(iph, iph->ihl);`, and forwarding uses the incremental `ip_decrease_ttl()` instead.',
    },
    quiz: [
      { q: 'A TCP skb has 4000 bytes of payload and gso_size 1448. How many segments go on the wire?', options: ['2', '3', '4', '1'], answer: 1, explain: '1448 + 1448 + 1104 = 4000: three segments, as the program prints.' },
      { q: 'Where does segmentation happen if the NIC does NOT support TSO?', options: ['In tcp_sendmsg', 'In skb_gso_segment(), called from validate_xmit_skb just before the driver', 'In the qdisc', 'It does not: TCP sends MSS-sized skbs'], answer: 1, explain: 'GSO keeps big skbs through the stack and segments in software at the last moment.' },
      { q: 'A received skb is marked CHECKSUM_UNNECESSARY. What does TCP do with the checksum?', options: ['Recomputes it', 'Trusts the NIC\'s verification and skips its own', 'Drops the packet', 'Stores it in skb->csum'], answer: 1, explain: 'UNNECESSARY means the device already verified the checksum.' },
      { q: 'Why can GRO packets be forwarded, while LRO packets cannot safely be?', options: ['GRO is faster', 'GRO keeps enough header information to re-segment into the original packets; LRO does not', 'LRO packets are encrypted', 'GRO packets are smaller'], answer: 1, explain: 'GRO marks merged skbs with gso_size/gso_type so GSO can recreate the segments exactly.' },
    ],
    practical: { task: 'Which ip_summed value tells the NIC to finish the TCP checksum using csum_start and csum_offset? (the constant name)', accept: ['checksum_partial', 'checksum_partial (3)'], hint: 'The stack did only part of the work.', explain: '`CHECKSUM_PARTIAL` (3): the device completes the checksum from csum_start and writes it at csum_start + csum_offset.' },
  }),
];
