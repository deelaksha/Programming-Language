import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-hostif split into 2 one-idea lessons: SAI host interfaces, and the vendor kernel modules behind them.
// Programs are user-space MODELS that run in the simulator. Checked against opencomputeproject/SAI master
// (inc/saihostif.h), upstream sonic-swss (orchagent/portsorch.cpp addHostIntfs, orchagent/copporch.cpp),
// sonic-buildimage (files/image_config/copp/copp_cfg.j2), and Linux 6.1 and 7.0 headers (netdevice.h,
// etherdevice.h, net/psample.h). Kernel modules are described vendor-neutrally.
export const parts: Lesson[] = [
  L({
    id: 'm15-hostif.1', title: 'Host interface',
    summary: 'A SAI host interface is a channel between the ASIC and host software. SONiC creates one Linux netdev (Ethernet0, Ethernet4, ...) per front-panel port, and the host interface table decides where each trapped packet goes.',
    prerequisites: ['m15-copp', 'm15-sai'],
    intro: [
      "Linux on the switch CPU should see the front-panel ports as normal network interfaces, so that ordinary software works: `ip link`, `tcpdump`, a BGP daemon opening a TCP socket, lldpd sending LLDP out of one particular port. But the ports belong to the ASIC, not to a NIC. A **host interface (hostif)** bridges that gap: a SAI object that carries packets between the ASIC's CPU port and host software.",
      "saihostif.h defines three types of host interface: **SAI_HOSTIF_TYPE_NETDEV** (a Linux network interface, a **netdev**), **SAI_HOSTIF_TYPE_FD** (a file descriptor) and **SAI_HOSTIF_TYPE_GENETLINK** (a generic netlink channel). SONiC creates one NETDEV host interface per **front-panel port**, with SAI_HOSTIF_ATTR_OBJ_ID set to the port's object ID and SAI_HOSTIF_ATTR_NAME set to the port's name, such as `Ethernet0`. That is where the EthernetN interfaces on a SONiC switch come from.",
      "When the ASIC traps a packet (m15-copp), the packet arrives with its trap id and its source port. A **host interface table entry** (SAI_OBJECT_TYPE_HOSTIF_TABLE_ENTRY) is the sorting desk that chooses the channel: the netdev of the source port, a generic netlink group, or a file descriptor. A **wildcard entry** matches any trap and serves as the default.",
      "**The path is: trap → host interface table entry → netdev (or another channel).**",
    ],
    terms: [
      { term: 'Host interface (hostif)', meaning: 'A SAI object connecting packets between the ASIC and host software: a netdev, a file descriptor or a generic netlink channel.' },
      { term: 'netdev', meaning: 'A Linux network interface (struct net_device), as seen by ip link, tcpdump and sockets.' },
      { term: 'Front-panel port', meaning: 'A physical port on the front of the switch, named Ethernet0, Ethernet4, ... in SONiC.' },
      { term: 'Host interface table entry', meaning: 'A SAI object that maps trapped packets (by trap, port, or wildcard) to a delivery channel.' },
      { term: 'Wildcard entry', meaning: 'A table entry that matches any trap; used as the default.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of SAI host interface dispatch (names shortened from saihostif.h).
// A trapped packet arrives with its trap id and source port; the host interface table
// says which channel delivers it: the netdev of the source port, or a generic netlink group.
enum { TRAP_LLDP, TRAP_ARP_REQUEST, TRAP_SAMPLEPACKET };
enum { CH_NETDEV_PHYSICAL_PORT, CH_GENETLINK };
const char *trap_name[3] = {"lldp", "arp_req", "samplepacket"};
const char *netdev[4] = {"Ethernet0", "Ethernet4", "Ethernet8", "Ethernet12"};  // one NETDEV hostif per port

struct entry { int trap; int channel; };       // trap -1 = wildcard (any trap)
struct entry table[2] = { { TRAP_SAMPLEPACKET, CH_GENETLINK }, { -1, CH_NETDEV_PHYSICAL_PORT } };

void cpu_rx(int trap, int port) {
    for (int pass = 0; pass < 2; pass++)         // this model: an exact trap entry beats the wildcard
        for (int i = 0; i < 2; i++) {
            int match = pass == 0 ? table[i].trap == trap : table[i].trap == -1;
            if (!match) continue;
            if (table[i].channel == CH_GENETLINK)
                printf("%-12s port %d -> genetlink psample/packets\\n", trap_name[trap], port);
            else
                printf("%-12s port %d -> netdev %s\\n", trap_name[trap], port, netdev[port]);
            return;
        }
    printf("%-12s port %d -> no entry, dropped\\n", trap_name[trap], port);
}

int main(void) {
    cpu_rx(TRAP_LLDP, 0);
    cpu_rx(TRAP_ARP_REQUEST, 2);
    cpu_rx(TRAP_SAMPLEPACKET, 1);
    return 0;
}
`, note: 'A model of host interface dispatch. The table has a wildcard entry (any trap → the netdev of the source port) and an entry for sampled packets (→ generic netlink psample/packets). Watch LLDP from port 0 land on Ethernet0, the ARP request from port 2 on Ethernet8, and the sample go to netlink instead of a netdev.' },
    internals: [
      "**Create.** In upstream sonic-swss, PortsOrch::addHostIntfs builds exactly this attribute list for every port: SAI_HOSTIF_ATTR_TYPE = SAI_HOSTIF_TYPE_NETDEV, SAI_HOSTIF_ATTR_OBJ_ID = the port's OID, SAI_HOSTIF_ATTR_NAME = the port name copied into value.chardata (at most SAI_HOSTIF_NAME_SIZE - 1 = 15 characters), and SAI_HOSTIF_ATTR_OPER_STATUS, then calls create_hostif. The port names come from the platform's port configuration (port_config.ini or platform.json), which lists each port's name and lanes.",
      "**Route.** A table entry has four attributes in saihostif.h: SAI_HOSTIF_TABLE_ENTRY_ATTR_TYPE (PORT, LAG, VLAN, TRAP_ID or WILDCARD), _OBJ_ID and _TRAP_ID (what to match), _CHANNEL_TYPE (CB, FD, NETDEV_PHYSICAL_PORT, NETDEV_LOGICAL_PORT, NETDEV_L3 or GENETLINK) and _HOST_IF (the target host interface, for FD and GENETLINK). SONiC's CoppOrch creates a default entry with type WILDCARD and channel NETDEV_PHYSICAL_PORT: every trapped packet goes to the netdev of the port it came in on. For trap groups configured with a genetlink name, such as the sFlow group with psample, it creates a GENETLINK host interface and TRAP_ID entries with channel GENETLINK.",
      "**Deliver.** Only packets the ASIC traps or copies to the CPU reach a netdev. Transit traffic is forwarded inside the ASIC and never appears there. That is why tcpdump on Ethernet0 shows LLDP, ARP and BGP but not the traffic routed through the port. Details (optional): the SAI header does not say how a TRAP_ID entry and the WILDCARD entry are ranked when both match; the model simply prefers the exact trap entry.",
    ],
    experiments: [
      'Example 1: `cpu_rx(TRAP_LLDP, 0)` finds no LLDP entry and falls through to the wildcard entry, channel NETDEV_PHYSICAL_PORT. It delivers on netdev[0], Ethernet0: the port the frame came in on.',
      'Example 2: `cpu_rx(TRAP_SAMPLEPACKET, 1)` matches the samplepacket entry, whose channel is GENETLINK. The sample goes to the psample netlink group, and Ethernet4 never sees it.',
      'Example 3: SONiC creates the netdev for port Ethernet8 with SAI_HOSTIF_ATTR_TYPE = SAI_HOSTIF_TYPE_NETDEV, SAI_HOSTIF_ATTR_OBJ_ID = the OID of that port and SAI_HOSTIF_ATTR_NAME = "Ethernet8". The wildcard entry then delivers a packet trapped on that port to Ethernet8.',
      'Add an entry { TRAP_ARP_REQUEST, CH_GENETLINK } to the table (make it 3 entries). Where does the ARP request from port 2 go now?',
    ],
    debug: {
      brief: 'After a CoPP change, the sFlow collector receives no samples at all, while tcpdump on Ethernet4 and Ethernet12 shows sampled packets arriving. Step the dispatch.',
      code: `#include <stdio.h>

enum { TRAP_LLDP, TRAP_ARP_REQUEST, TRAP_SAMPLEPACKET };
enum { CH_NETDEV_PHYSICAL_PORT, CH_GENETLINK };
const char *trap_name[3] = {"lldp", "arp_req", "samplepacket"};
const char *netdev[4] = {"Ethernet0", "Ethernet4", "Ethernet8", "Ethernet12"};

struct entry { int trap; int channel; };       // trap -1 = wildcard (any trap)
struct entry table[1] = { { -1, CH_NETDEV_PHYSICAL_PORT } };

void cpu_rx(int trap, int port) {
    for (int i = 0; i < 1; i++)
        if (table[i].trap == trap || table[i].trap == -1) {
            if (table[i].channel == CH_GENETLINK) printf("%-12s -> genetlink psample/packets\\n", trap_name[trap]);
            else printf("%-12s -> netdev %s\\n", trap_name[trap], netdev[port]);
            return;
        }
}

int main(void) {
    cpu_rx(TRAP_LLDP, 0);
    cpu_rx(TRAP_SAMPLEPACKET, 1);
    cpu_rx(TRAP_SAMPLEPACKET, 3);
    return 0;
}
`,
      hint: 'Which entry does a samplepacket trap match in this table?',
      rootCause: 'The table has only the wildcard entry. Without a TRAP_ID entry for the samplepacket trap with channel GENETLINK, samples match the wildcard and are delivered to the netdev of their source port, so the sFlow agent listening on psample gets nothing.',
      fix: 'Add the entry { TRAP_SAMPLEPACKET, CH_GENETLINK } (in SONiC: the trap group with genetlink_name psample and genetlink_mcgrp_name packets, from which CoppOrch creates the GENETLINK host interface and table entry).',
    },
    quiz: [
      { q: 'tcpdump on Ethernet0 on a hardware switch shows ARP and LLDP but not the bulk of the traffic routed through that port. Why?', options: ['Only packets trapped or copied to the CPU reach the netdev; transit traffic stays in the ASIC', 'tcpdump is broken on switches', 'Routed traffic is encrypted', 'The netdev is down'], answer: 0, explain: 'The netdev carries the CPU\'s packets; forwarding happens in hardware.' },
      { q: 'Which SAI host interface type creates Ethernet0-style interfaces?', options: ['SAI_HOSTIF_TYPE_NETDEV', 'SAI_HOSTIF_TYPE_FD', 'SAI_HOSTIF_TYPE_GENETLINK', 'SAI_HOSTIF_TYPE_PORT'], answer: 0, explain: 'NETDEV creates a kernel network interface, named with SAI_HOSTIF_ATTR_NAME. There is no SAI_HOSTIF_TYPE_PORT.' },
      { q: 'What decides whether a trapped packet goes to a netdev or to a netlink group?', options: ['A host interface table entry and its channel type', 'The packet\'s destination MAC', 'The Linux routing table', 'The collector'], answer: 0, explain: 'SAI_HOSTIF_TABLE_ENTRY_ATTR_CHANNEL_TYPE chooses NETDEV_PHYSICAL_PORT, GENETLINK, FD, ...' },
      { q: 'SONiC\'s default host interface table entry has type WILDCARD and channel NETDEV_PHYSICAL_PORT. Where does a trapped LLDP frame from port Ethernet8 go?', options: ['To the Ethernet8 netdev', 'To Ethernet0, the first netdev', 'To the psample group', 'It is dropped'], answer: 0, explain: 'NETDEV_PHYSICAL_PORT delivers on the netdev of the port the packet came in on.' },
    ],
    practical: { task: 'SAI_HOSTIF_NAME_SIZE is 16, and the name needs a terminating null byte. How many characters can a host interface name have at most?', accept: ['15', '15 characters'], hint: 'One byte is the \\0.', explain: '16 - 1 = 15; SONiC truncates longer names to 15 bytes and logs a warning.' },
  }),

  L({
    id: 'm15-hostif.2', title: 'Kernel module',
    summary: 'Behind each NETDEV host interface is a vendor kernel module. It creates the Linux netdevs and moves packets between them and the ASIC\'s CPU port through DMA rings and a metadata header.',
    prerequisites: ['m15-hostif.1'],
    intro: [
      "A NETDEV host interface has to become a real `struct net_device` inside the Linux kernel, and packets have to move between it and the ASIC. That needs kernel code. For switch ASICs used with SAI, the chip vendor ships it as an **out-of-tree module** set: kernel modules built outside the kernel source tree and loaded when the switch boots.",
      "The work is usually split in two. A **device-access module** claims the PCIe device, maps its registers, allocates DMA memory, and lets the user-space SDK reach them. A **packet-I/O module** creates a netdev when the vendor's SAI library asks for one (using the name from SAI_HOSTIF_ATTR_NAME) and runs the CPU port's receive and transmit **DMA rings** (m14-rings).",
      "Receive: the ASIC DMA-writes a trapped packet into an RX ring together with a **metadata header** that holds the source port and the trap reason. The module reads the ring, strips the header, finds the netdev for that source port, and hands the packet to the Linux network stack as if it had arrived on that interface. Transmit is the mirror image: a packet sent on Ethernet12 gets a header saying \"send out of ASIC port 3\" and is DMA'd to the ASIC.",
      "Upstream Linux has another model, **switchdev**: the ports are netdevs too, but kernel state (bridges, routes) is programmed into the ASIC by an in-kernel driver.",
    ],
    terms: [
      { term: 'Out-of-tree module', meaning: 'A kernel module built outside the Linux source tree, here shipped by the chip vendor.' },
      { term: 'Device-access module', meaning: 'A kernel module that gives the SDK access to the chip\'s PCIe registers and DMA memory.' },
      { term: 'Packet-I/O module', meaning: 'A kernel module that creates the port netdevs and moves packets between them and the ASIC\'s CPU port.' },
      { term: 'Metadata header', meaning: 'Extra bytes the ASIC puts before a packet sent to the CPU (source port, trap reason), or that the driver puts before a packet sent to the ASIC (egress port).' },
      { term: 'switchdev', meaning: 'The upstream Linux model in which a switch\'s ports are netdevs and kernel state (bridges, routes) is programmed into the ASIC by an in-kernel driver.' },
    ],
    program: { code: `#include <stdio.h>

// MODEL of the packet path in a vendor kernel module. The ASIC DMA-writes each trapped
// packet into an RX ring with a metadata header (source port, trap reason); the module
// drains the ring and hands each packet to the netdev of that front-panel port.
#define RING 4
int ring_port[RING], ring_reason[RING], ring_len[RING], ring_full[RING];
int head = 0, tail = 0;
const char *netdev[4] = {"Ethernet0", "Ethernet4", "Ethernet8", "Ethernet12"};  // index = ASIC port
const char *reason[3] = {"lldp", "arp_req", "bgp"};

int asic_rx(int port, int why, int len) {        // "hardware": fill one descriptor
    if (ring_full[head]) return 0;               // ring full: the packet is lost
    ring_port[head] = port; ring_reason[head] = why; ring_len[head] = len;
    ring_full[head] = 1;
    head = (head + 1) % RING;
    return 1;
}

void module_poll(void) {                         // kernel module: drain the ring
    while (ring_full[tail]) {
        printf("rx %-10s %4d bytes, reason %s\\n", netdev[ring_port[tail]], ring_len[tail], reason[ring_reason[tail]]);
        ring_full[tail] = 0;                     // give the descriptor back to the ASIC
        tail = (tail + 1) % RING;
    }
}

int main(void) {
    asic_rx(3, 0, 120);
    asic_rx(0, 1, 60);
    asic_rx(3, 2, 85);
    module_poll();
    int lost = 0;
    for (int i = 0; i < 6; i++) lost += !asic_rx(1, 1, 60);   // a burst bigger than the ring
    printf("burst: %d lost because the ring was full\\n", lost);
    module_poll();
    printf("tx Ethernet12 90 bytes: module adds a header \\"send out of ASIC port 3\\"\\n");
    return 0;
}
`, note: 'A model: asic_rx plays the ASIC filling the 4-entry RX ring, module_poll plays the kernel module draining it and choosing the netdev from the source port. Watch head and tail move around the ring, the burst of 6 packets lose 2 because the ring is full, and the last line show the TX direction.' },
    internals: [
      "**Kernel calls.** The kernel calls a packet-I/O module would use are the ordinary netdev ones (checked in Linux 6.1 and 7.0 headers): `alloc_etherdev(sizeof_priv)` allocates an Ethernet net_device, `register_netdev(dev)` makes it visible (ip link shows it under its name), `netif_receive_skb(skb)` hands a received packet to the stack (or NAPI's GRO path), and `unregister_netdev(dev)` removes it. For samples, include/net/psample.h provides `psample_sample_packet(group, skb, sample_rate, md)` with a group from `psample_group_get(net, group_num)`.",
      "**Rings.** How the vendor SAI library asks the module to create a netdev (an ioctl, a netlink message, a character device) is vendor-specific and not part of SAI. The CPU port usually has several queues (the CoPP CPU queues), and the driver can map them to separate rings so that high-priority traffic is processed first. A ring that is not drained fast enough drops packets, which is one reason CoPP limits the rate of each trap group.",
      "**Two models.** In SONiC, the netdevs are mainly packet I/O: daemons read routes and neighbors from the kernel and program the ASIC through SAI. In switchdev (upstream Linux), the kernel itself is the control plane: adding a route or a bridge port on the netdev makes the in-kernel driver program the ASIC. Both give operators \"Linux interfaces\", with different paths to the hardware.",
    ],
    experiments: [
      'Example 1: three asic_rx calls fill slots 0, 1 and 2 and move head to 3. module_poll then reads slots 0, 1, 2 in order and prints Ethernet12, Ethernet0, Ethernet12. netdev[ring_port[tail]] turns the source port from the metadata into the netdev.',
      'Example 2: the burst offers 6 packets to a ring with 4 free slots. The first 4 succeed. The 5th and 6th find ring_full[head] set and return 0, so the program prints "burst: 2 lost". Those packets are gone: nothing retries them.',
      'Example 3: the TX line shows the reverse. A packet sent on Ethernet12 gets a header naming ASIC port 3, so the ASIC sends it out of that port directly, without a forwarding lookup.',
      'Call module_poll() inside the burst loop after every asic_rx. How many packets are lost now, and what does that say about polling frequency?',
    ],
    debug: {
      brief: 'After a driver change, LLDP shows the wrong neighbors on every port: what is plugged into Ethernet0 appears on Ethernet4. Step the delivery code.',
      code: `#include <stdio.h>

// ASIC ports are numbered from 1 in this chip's metadata; netdev names come from the
// port map (ASIC port 1 = Ethernet0, port 2 = Ethernet4, ...).
const char *netdev[4] = {"Ethernet0", "Ethernet4", "Ethernet8", "Ethernet12"};

void deliver(int asic_port, const char *what) {
    printf("%s from ASIC port %d -> %s\\n", what, asic_port, netdev[asic_port % 4]);
}

int main(void) {
    deliver(1, "LLDP");
    deliver(2, "LLDP");
    deliver(4, "LLDP");
    return 0;
}
`,
      hint: 'The ASIC numbers ports from 1, the netdev array from 0.',
      rootCause: 'netdev[asic_port % 4] maps port 1 to index 1 (Ethernet4), port 2 to Ethernet8 and port 4 to index 0 (Ethernet0): an off-by-one between 1-based ASIC port numbers and the 0-based array. Every packet is delivered to the neighbouring interface.',
      fix: 'Index with netdev[asic_port - 1], or better, keep an explicit table from ASIC port to netdev built from the port configuration, so numbering conventions do not leak into the code.',
    },
    quiz: [
      { q: 'What does the metadata header on a packet from the ASIC to the CPU carry, at minimum?', options: ['The source port and the reason (trap)', 'The destination IP address', 'The CPU core number', 'The FDB table'], answer: 0, explain: 'The driver needs the source port to pick the netdev, and the reason to dispatch.' },
      { q: 'Who provides the kernel modules that create the EthernetN netdevs on a SAI-based switch?', options: ['The chip vendor, as out-of-tree modules', 'The upstream Linux kernel, always', 'The sFlow collector', 'The BGP daemon'], answer: 0, explain: 'The vendor ships them with its SAI library and SDK.' },
      { q: 'A burst of trapped packets arrives faster than the module drains the RX ring. What happens to the excess?', options: ['It is dropped when the ring is full', 'It is forwarded by the ASIC instead', 'It waits in the netdev forever', 'The CPU slows the ASIC down'], answer: 0, explain: 'A full ring has no free descriptor, so further packets are lost.' },
      { q: 'Which kernel call makes a newly allocated net_device visible to ip link?', options: ['register_netdev()', 'netif_receive_skb()', 'alloc_etherdev()', 'psample_sample_packet()'], answer: 0, explain: 'alloc_etherdev only allocates it; register_netdev registers it with the kernel.' },
    ],
    practical: { task: 'In the program, change RING to 8 and run it. How many packets of the burst are lost?', accept: ['0', 'none', 'zero'], hint: 'The ring was drained before the burst. How many free slots does it have now?', explain: 'All 8 slots are free after the first poll, so all 6 packets of the burst fit: 0 lost.' },
  }),
];
