import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 16, status: 'ready' });

// m16-sdk split into 3 one-idea lessons: the SDK boundary, the driver boundary, the host interface.
// Vendor-neutral on purpose: no chip, vendor or SDK names. Every program is a user-space MODEL of a made-up
// chip and runs in the simulator. SAI names checked against opencomputeproject/SAI inc/ (sai.h, saihostif.h,
// saivlan.h); SONiC names against public upstream sonic-net/sonic-swss (orchagent/portsorch.cpp, copporch.cpp),
// sonic-net/sonic-sairedis (vslib, saisdkdump) and sonic-net/sonic-buildimage (files/image_config/copp/copp_cfg.j2).
// Kernel API names checked against the Linux 7.0 headers on this machine (include/linux/pci.h, dma-mapping.h,
// interrupt.h, mm.h, netdevice.h).
export const parts: Lesson[] = [
  L({
    id: 'm16-sdk.1', title: 'SDK boundary',
    summary: 'The vendor SDK sits below the vendor SAI. It knows one chip family and turns each SAI object into that chip\'s own table entries.',
    prerequisites: ['m16-syncd', 'm7-queue'],
    intro: [
      'SAI describes a switch in chip-independent objects: a VLAN, a VLAN member, a route. A real chip has none of those. It has tables and registers, laid out differently for each chip family. The code that knows that layout is the vendor\'s **SDK** (software development kit). The vendor SAI is built on top of it: each SAI call becomes SDK calls, and the SDK encodes them as table entries.',
      'This line is the **SDK boundary**. **Above it, everything speaks SAI and is the same on every platform** (orchagent, libsairedis, syncd). Below it, everything is vendor code and differs per chip. In a common design the SDK is a user-space library loaded into the syncd process together with the vendor SAI, so a crash in it takes syncd down.',
      'Take one SAI VLAN member: "port 3 belongs to VLAN 100, tagged". One chip might store it as a bit in a per-VLAN **port bitmap**. Another might store an entry in a membership table keyed by (VLAN, port). SAI does not care which. Only the SDK does.',
    ],
    terms: [
      { term: 'SDK', meaning: 'The vendor library that knows one chip family\'s tables and registers. The vendor SAI calls it.' },
      { term: 'SDK boundary', meaning: 'The line between chip-independent SAI objects above and chip-specific encoding below.' },
      { term: 'Port bitmap', meaning: 'An integer with one bit per port: bit 3 set means port 3 is a member.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL of an SDK below a vendor SAI. The \"chip\" is made up: its VLAN table has\n// one row per VLAN id, holding a member-port bitmap and an untagged-port bitmap.\nunsigned member_bmp[4096], untag_bmp[4096];\n\n// what the vendor SAI calls when syncd creates a VLAN member\nvoid sdk_vlan_port_add(int vlan, int port, int untagged) {\n    member_bmp[vlan] |= 1u << port;\n    if (untagged) untag_bmp[vlan] |= 1u << port;\n    else untag_bmp[vlan] &= ~(1u << port);\n    printf(\"VLAN %d row: members 0x%02x, untagged 0x%02x\\n\", vlan, member_bmp[vlan], untag_bmp[vlan]);\n}\nint main(void) {\n    sdk_vlan_port_add(100, 0, 1);    // SAI_VLAN_TAGGING_MODE_UNTAGGED on port 0\n    sdk_vlan_port_add(100, 3, 0);    // SAI_VLAN_TAGGING_MODE_TAGGED on port 3\n    sdk_vlan_port_add(200, 3, 1);\n    printf(\"port 3 in VLAN 100: %s\\n\", (member_bmp[100] >> 3) & 1u ? \"yes\" : \"no\");\n    return 0;\n}\n", note: 'A user-space MODEL of a made-up chip, not any real one. Each call is what a vendor SAI might ask its SDK to do for one SAI VLAN member: set the port\'s bit in the VLAN\'s member bitmap, and set or clear it in the untagged bitmap (bit operations from m1-bitmask). Watch row 100 go from 0x01 to 0x09 when port 3 joins tagged.' },
    internals: [
      '**Translate.** For each SAI object the vendor SAI returns a RID, and it remembers which SDK resources (table rows, bitmap bits, hardware indexes) belong to that RID. A later remove or set then touches exactly those. The RID format is the vendor\'s choice, so syncd treats it as an opaque number.',
      '**Place.** Chips have limited table space. When a table is full, the SDK cannot place the entry, and the vendor SAI returns an error status such as `SAI_STATUS_TABLE_FULL` or `SAI_STATUS_INSUFFICIENT_RESOURCES` (both in SAI\'s saistatus.h).',
      '**Report.** syncd passes the status up. In synchronous mode orchagent sees it and can retry or log.',
      '**Dump (optional).** SAI has a debug hook across this boundary. `sai_dbg_generate_dump` in sai.h asks the vendor library to write its internal state to a file, and upstream sonic-sairedis has a small tool, `saisdkdump`, that calls it. What the dump contains is up to the vendor.',
    ],
    experiments: [
      'Example 1: port 0 joins VLAN 100 untagged. member_bmp[100] becomes `1u << 0` = 0x01, and untag_bmp[100] also becomes 0x01. Frames for VLAN 100 leave port 0 without a tag.',
      'Example 2: port 3 then joins VLAN 100 tagged. member_bmp[100] = 0x01 | 0x08 = 0x09, and `untag_bmp[100] &= ~(1u << 3)` leaves 0x01. Port 3 is a member, and it keeps the tag.',
      'Example 3: the same port 3 joins VLAN 200 untagged. Row 200 is separate, so member_bmp[200] = untag_bmp[200] = 0x08. A port can be untagged in one VLAN and tagged in another, because the chip keeps one row per VLAN.',
    ],
    debug: {
      brief: 'Removing port 1 from VLAN 100 should leave ports 0 and 3 (0x09), but the row ends up as 0x02. Run it.',
      code: "#include <stdio.h>\n\n// MODEL: a made-up chip's VLAN row as a member-port bitmap.\nunsigned member_bmp[4096];\n\nvoid sdk_vlan_port_add(int vlan, int port)    { member_bmp[vlan] |= 1u << port; }\nvoid sdk_vlan_port_remove(int vlan, int port) { member_bmp[vlan] &= 1u << port; }\n\nint main(void) {\n    sdk_vlan_port_add(100, 0);\n    sdk_vlan_port_add(100, 1);\n    sdk_vlan_port_add(100, 3);\n    printf(\"before: 0x%02x\\n\", member_bmp[100]);\n    sdk_vlan_port_remove(100, 1);              // remove port 1 only\n    printf(\"after removing port 1: 0x%02x\\n\", member_bmp[100]);\n    return 0;\n}\n",
      hint: 'Which bits survive `x &= 1u << port`?',
      rootCause: '`member_bmp[vlan] &= 1u << port` keeps only the bit of the port being removed and clears every other one: 0x0b & 0x02 = 0x02. To clear a single bit the mask must be inverted.',
      fix: '`member_bmp[vlan] &= ~(1u << port);` gives 0x0b & ~0x02 = 0x09.',
    },
    quiz: [
      { q: 'Which layer knows how a VLAN member is encoded in a particular chip\'s tables?', options: ['The vendor SDK', 'orchagent', 'libsairedis', 'Redis'], answer: 0, explain: 'Everything above the vendor SAI speaks chip-independent SAI; the SDK below it knows the chip.' },
      { q: 'In the lesson program, what does the second line print?', options: ['VLAN 100 row: members 0x09, untagged 0x01', 'VLAN 100 row: members 0x08, untagged 0x08', 'VLAN 100 row: members 0x09, untagged 0x09', 'VLAN 100 row: members 0x03, untagged 0x01'], answer: 0, explain: 'Port 3 adds bit 3 (0x08) to the members, and being tagged it is cleared from the untagged bitmap, which keeps port 0 only.' },
      { q: 'Why does syncd treat a RID as an opaque number?', options: ['Its format and meaning belong to the vendor SAI', 'It is encrypted', 'It is always 0', 'Redis cannot store it'], answer: 0, explain: 'Only the vendor SAI knows what a RID stands for inside the SDK. syncd only stores and passes it back.' },
      { q: 'A route add fails because the chip\'s route table is full. Which layer first finds out?', options: ['The SDK / vendor SAI, which returns an error status', 'orchagent, before the call', 'CONFIG_DB', 'The Linux kernel'], answer: 0, explain: 'Only the code below the SDK boundary knows the table sizes; the status then travels up through syncd.' },
    ],
    practical: { task: 'A made-up chip keeps a VLAN\'s members as a bitmap. Ports 0, 2 and 3 are members. What is the bitmap in hex (like 0x0d)?', accept: ['0x0d', '0xd', '13'], hint: 'Add 1 << 0, 1 << 2 and 1 << 3.', explain: '1 + 4 + 8 = 13 = 0x0d.' },
  }),

  L({
    id: 'm16-sdk.2', title: 'Driver boundary',
    summary: 'A kernel driver owns the chip as a PCIe device (register window, DMA memory, interrupts). It gives the user-space SDK a controlled way in.',
    prerequisites: ['m16-sdk.1'],
    intro: [
      'The SDK must read and write the chip. But the chip is a **PCIe device**, and **only the kernel may claim a device**. So below the SDK runs a second line, the **driver boundary**.',
      'On the kernel side sits a **kernel module**: a driver loaded into the running kernel. It finds the device, enables it, maps its register window (a **BAR**), sets up DMA memory and takes its interrupts. These are the steps from m14-probe, m14-mmio, m14-dma and m14-irq.',
      'The driver then lets the user-space SDK in. A common way is a character device whose `mmap` maps the register window into the SDK\'s address space, so the SDK writes registers with plain memory stores. Further calls on that device hand out DMA buffers and wait for interrupts. Linux also has generic frameworks for exactly this split: UIO and VFIO.',
      'Many chips do not expose their big tables in the window. The SDK uses **indirect access**: it writes a table address and the data into two registers, then writes a **command register**. The chip performs the table write and sets a status bit. **Write the command register last**: it starts the operation.',
    ],
    terms: [
      { term: 'Kernel module', meaning: 'Code loaded into the running Linux kernel, such as a device driver.' },
      { term: 'BAR', meaning: 'Base address register: a memory window of a PCIe device that holds its registers.' },
      { term: 'Driver boundary', meaning: 'The line between kernel code that owns the device and the user-space SDK that programs it.' },
      { term: 'Indirect access', meaning: 'Reaching chip memory through address, data and command registers instead of a direct mapping.' },
      { term: 'Command register', meaning: 'A register whose write starts an operation in the device.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: a made-up chip's register window (a PCIe BAR) as the SDK sees it after\n// a kernel module mapped it. Table memory inside the chip is reached indirectly.\nenum { TABLE_ADDR, TABLE_DATA, CMD, STATUS };     // register numbers in the window\nunsigned bar[4];\nunsigned table_mem[8];                             // inside the chip, not mapped\n\nvoid chip_reacts(void) {                           // the hardware side\n    if (bar[CMD] == 1) { table_mem[bar[TABLE_ADDR]] = bar[TABLE_DATA]; bar[CMD] = 0; bar[STATUS] = 1; }\n}\nvoid sdk_table_write(unsigned addr, unsigned data) {   // user-space SDK code\n    bar[STATUS] = 0;\n    bar[TABLE_ADDR] = addr;\n    bar[TABLE_DATA] = data;\n    bar[CMD] = 1;                                  // writing CMD starts the operation\n    chip_reacts();\n    printf(\"table[%u] <- 0x%08x: %s\\n\", addr, data, bar[STATUS] ? \"done\" : \"busy\");\n}\nint main(void) {\n    sdk_table_write(2, 0x00000064);\n    sdk_table_write(5, 0x80000009);\n    printf(\"table[2] = 0x%08x, table[5] = 0x%08x\\n\", table_mem[2], table_mem[5]);\n    return 0;\n}\n", note: 'A user-space MODEL of a made-up chip: bar[] stands for the mapped register window and table_mem[] for memory inside the chip that is not mapped. chip_reacts() plays the hardware. Watch the SDK set address and data first and write CMD last; the chip then copies the data and sets STATUS.' },
    internals: [
      '**Probe.** Names from the Linux 7.0 headers, all long-standing APIs. `pci_register_driver` registers the driver. Its probe calls `pci_enable_device`, maps a BAR with `pci_iomap` (or the managed `pcim_iomap`), allocates descriptor rings with `dma_alloc_coherent`, and sets up interrupts with `pci_alloc_irq_vectors` and `request_irq`.',
      '**Map.** A driver that lets user space map the BAR implements `mmap` for its character device with `io_remap_pfn_range` (or `remap_pfn_range`).',
      '**Write and wait.** In a real driver, register writes go through `writel`/`iowrite32` on an `__iomem` pointer, not plain stores. The chip may take time to finish: the SDK polls the status register (with a time limit) or sleeps until an interrupt says the operation is done. The model finishes at once because chip_reacts() is called directly.',
      '**Receive.** Packets are the kernel side\'s second job. Trapped packets reach the CPU by DMA into receive rings (m14-rings). The driver turns them into Linux packets on network devices (`register_netdev`, `netif_receive_skb` or `napi_gro_receive`). The next part covers this.',
    ],
    experiments: [
      'Example 1: `sdk_table_write(2, 0x64)` writes TABLE_ADDR = 2, TABLE_DATA = 0x64, then CMD = 1. The chip copies bar[TABLE_DATA] into table_mem[2], clears CMD and sets STATUS = 1, so the program prints "done".',
      'Example 2: table_mem[] is not in the window. The SDK cannot write `table_mem[5] = 9` itself; the only path is the three registers. That is why one SAI call can turn into many register writes underneath.',
      'Example 3: with UIO, the user-space side opens `/dev/uioN` and maps the device memory with `mmap`. A blocking `read` on the same file returns when an interrupt has arrived. The kernel module stays small, and the SDK does the chip logic.',
    ],
    debug: {
      brief: 'This SDK writes value 0x64 to entry 2 and 0x99 to entry 5, but entry 2 ends up 0 and entry 5 ends up 0x64. Run it.',
      code: "#include <stdio.h>\n\n// MODEL: indirect table write through a register window. The chip acts as soon as CMD is written.\nenum { TABLE_ADDR, TABLE_DATA, CMD, STATUS };\nunsigned bar[4];\nunsigned table_mem[8];\n\nvoid write_reg(int reg, unsigned v) {\n    bar[reg] = v;\n    if (reg == CMD && v == 1) { table_mem[bar[TABLE_ADDR]] = bar[TABLE_DATA]; bar[CMD] = 0; bar[STATUS] = 1; }\n}\nvoid sdk_table_write(unsigned addr, unsigned data) {\n    write_reg(TABLE_ADDR, addr);\n    write_reg(CMD, 1);\n    write_reg(TABLE_DATA, data);\n}\nint main(void) {\n    sdk_table_write(2, 0x64);\n    sdk_table_write(5, 0x99);\n    printf(\"table[2] = 0x%x, table[5] = 0x%x\\n\", table_mem[2], table_mem[5]);\n    return 0;\n}\n",
      hint: 'At the moment CMD is written, what is in TABLE_DATA?',
      rootCause: 'sdk_table_write writes CMD before TABLE_DATA. The chip acts on the CMD write, so it stores whatever TABLE_DATA held from the previous call: 0 for the first write, 0x64 for the second. The new data arrives too late.',
      fix: 'Write the command register last: TABLE_ADDR, then TABLE_DATA, then CMD = 1. In real drivers, a barrier or a read-back may also be needed so the writes reach the device in that order.',
    },
    quiz: [
      { q: 'Why does the SDK need a kernel module to reach the chip?', options: ['Only the kernel can claim a PCIe device, map its BARs, set up DMA and take interrupts', 'User space cannot do arithmetic on registers', 'SAI requires it', 'Redis runs in the kernel'], answer: 0, explain: 'The kernel owns devices; the module then hands the SDK a mapped window and DMA buffers.' },
      { q: 'In indirect access, which register should be written last?', options: ['The command register', 'The data register', 'The address register', 'The status register'], answer: 0, explain: 'Writing the command starts the operation, so address and data must already be in place.' },
      { q: 'In the lesson program, what does the last line print?', options: ['table[2] = 0x00000064, table[5] = 0x80000009', 'table[2] = 0x00000000, table[5] = 0x00000064', 'table[2] = 0x80000009, table[5] = 0x00000064', 'table[2] = 0x00000064, table[5] = 0x00000000'], answer: 0, explain: 'Both writes set address and data before CMD, so each entry gets its own value.' },
      { q: 'Which kernel function allocates memory that both the CPU and the device can use for descriptor rings?', options: ['dma_alloc_coherent', 'pci_iomap', 'request_irq', 'register_netdev'], answer: 0, explain: 'dma_alloc_coherent returns a CPU pointer and a DMA address for the same buffer. pci_iomap maps registers, request_irq takes an interrupt.' },
    ],
    practical: { task: 'Which kernel function maps a PCI BAR so the driver can access the device registers? (pci_…)', accept: ['pci_iomap', 'pcim_iomap', 'pci_iomap()'], hint: 'It returns a void __iomem * for a given BAR number.', explain: 'pci_iomap(dev, bar, maxlen), or the managed pcim_iomap.' },
  }),

  L({
    id: 'm16-sdk.3', title: 'Host interface',
    summary: 'For each front-panel port, orchagent creates a SAI host interface. The vendor driver makes a Linux netdev with the port\'s name and delivers on it the packets the chip traps to the CPU.',
    prerequisites: ['m16-sdk.2'],
    intro: [
      'The switch\'s own software must send and receive real packets: BGP sessions, LLDP frames, ARP replies. Most packets never leave the chip. **Traps** (chip rules) send packets of chosen kinds to the CPU, through the **CPU port**. The chip adds **metadata** to each one, such as the ingress port and the trap reason. The driver uses it to decide where the packet goes in Linux.',
      'The destination is one Linux network device, a **netdev**, per port. orchagent asks for it with a SAI **host interface** (hostif): an object with `SAI_HOSTIF_ATTR_TYPE = SAI_HOSTIF_TYPE_NETDEV`, `SAI_HOSTIF_ATTR_OBJ_ID` = the port, and `SAI_HOSTIF_ATTR_NAME` = the port\'s name, such as `Ethernet0`. syncd passes the create to the vendor SAI, and the vendor\'s driver creates a netdev with that name.',
      'So **every front-panel port has a netdev of the same name**. That is why `ip link` on a SONiC switch lists `Ethernet0`, `Ethernet4`, and why bgpd can use an ordinary TCP socket.',
      'Sending works in reverse. Linux routes a packet out of netdev Ethernet4, and the driver hands it to the CPU port with metadata that tells the chip which port to send it from.',
    ],
    terms: [
      { term: 'Host interface (hostif)', meaning: 'A SAI object for a Linux netdev (or another channel to the CPU) bound to a port, LAG or VLAN.' },
      { term: 'Trap', meaning: 'A chip rule that sends matching packets (BGP, ARP, LLDP …) to the CPU.' },
      { term: 'CPU port', meaning: 'The chip port wired to the host CPU, used by trapped and CPU-sent packets.' },
      { term: 'Metadata', meaning: 'What the chip attaches to a packet sent to the CPU, such as ingress port and trap reason.' },
      { term: 'netdev', meaning: 'A Linux network device, as listed by ip link.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: host interfaces and trapped packets. create_hostif() fills the table\n// (SAI_HOSTIF_ATTR_OBJ_ID = the port, SAI_HOSTIF_ATTR_NAME = the netdev name).\nconst char *netdev[8];                  // indexed by front-panel port number\n\nvoid create_hostif(int port, const char *name) {\n    netdev[port] = name;\n    printf(\"hostif: port %d -> netdev %s\\n\", port, name);\n}\n// the driver takes a packet from the CPU port; the chip added the ingress port and trap\nvoid cpu_rx(int ingress_port, const char *trap) {\n    if (netdev[ingress_port] == 0) {\n        printf(\"rx %s from port %d: no host interface, dropped\\n\", trap, ingress_port);\n        return;\n    }\n    printf(\"rx %s from port %d -> %s\\n\", trap, ingress_port, netdev[ingress_port]);\n}\nint main(void) {\n    create_hostif(0, \"Ethernet0\");\n    create_hostif(1, \"Ethernet4\");\n    cpu_rx(1, \"bgp\");\n    cpu_rx(0, \"lldp\");\n    cpu_rx(5, \"arp_req\");\n    return 0;\n}\n", note: 'A user-space MODEL: netdev[] is the host interface table that create_hostif fills, and cpu_rx is the driver receiving a trapped packet with its metadata. Watch each packet go to the netdev of its ingress port, and the packet from port 5, which has no host interface, be dropped (what a real driver does then is vendor-specific).' },
    internals: [
      '**Create.** Upstream `PortsOrch::addHostIntfs` (sonic-swss orchagent/portsorch.cpp) sets `SAI_HOSTIF_ATTR_TYPE = SAI_HOSTIF_TYPE_NETDEV`, `SAI_HOSTIF_ATTR_OBJ_ID = port.m_port_id`, `SAI_HOSTIF_ATTR_NAME` = the alias and `SAI_HOSTIF_ATTR_OPER_STATUS`, then calls `sai_hostif_api->create_hostif`. The name is a char array of `SAI_HOSTIF_NAME_SIZE` (16) bytes, so a name may have at most 15 characters; PortsOrch warns and truncates longer ones.',
      '**Bind.** CoppOrch creates one wildcard host-interface **table entry** with channel `SAI_HOSTIF_TABLE_ENTRY_CHANNEL_TYPE_NETDEV_PHYSICAL_PORT`: deliver trapped packets on the netdev of the port they arrived on.',
      '**Trap and police.** CoPP (control plane policing) decides which packets are trapped. In upstream `copp_cfg.j2` (sonic-buildimage files/image_config/copp), trap ids such as `bgp,bgpv6` go to a trap group (`queue4_group1`) that has a CPU queue and a policer rate, so a flood of control packets cannot overload the CPU. In SAI these are `SAI_HOSTIF_TRAP_TYPE_BGP` with `SAI_HOSTIF_TRAP_ATTR_PACKET_ACTION = SAI_PACKET_ACTION_TRAP` and a trap group with `SAI_HOSTIF_TRAP_GROUP_ATTR_POLICER`.',
      '**Other channels (optional).** Not every host interface is a netdev. For sFlow, the same copp_cfg.j2 gives the sample trap `genetlink_name` "psample" and `genetlink_mcgrp_name` "packets". CoppOrch creates a hostif of type `SAI_HOSTIF_TYPE_GENETLINK`, and sampled packets reach user space through the Linux psample generic-netlink family. On SONiC VS, libsaivs implements host interfaces with Linux tap devices.',
    ],
    experiments: [
      'Example 1: a BGP packet arrives on port 1. A trap sends it to the CPU with metadata "port 1, trap bgp". The host interface table maps port 1 to Ethernet4, so bgpd\'s socket on Ethernet4\'s address receives it.',
      'Example 2: a routed transit packet from Ethernet4 to Ethernet8 matches no trap. The chip forwards it by itself. The CPU, the driver and the netdevs never see it.',
      'Example 3: an alias of 16 characters or more does not fit SAI_HOSTIF_ATTR_NAME (16 bytes including the terminating zero). PortsOrch logs a warning, and the netdev gets the first 15 characters.',
    ],
    debug: {
      brief: 'In this model, a BGP packet from the first front-panel port appears on Ethernet4 instead of Ethernet0, and LLDP from Ethernet4 appears on Ethernet8. Run it.',
      code: "#include <stdio.h>\n\n// MODEL: the chip numbers ports from 1 in its packet metadata; the host\n// interface table was filled with front-panel indexes that start at 0.\nconst char *netdev[8] = { \"Ethernet0\", \"Ethernet4\", \"Ethernet8\" };\n\nvoid cpu_rx(int meta_port, const char *trap) {\n    const char *dev = netdev[meta_port];\n    printf(\"rx %s, metadata port %d -> %s\\n\", trap, meta_port, dev ? dev : \"(none)\");\n}\nint main(void) {\n    cpu_rx(1, \"bgp\");      // arrived on the first front-panel port, Ethernet0\n    cpu_rx(2, \"lldp\");     // arrived on Ethernet4\n    return 0;\n}\n",
      hint: 'Where does the chip start counting ports in its metadata, and where does the table start?',
      rootCause: 'The metadata numbers ports from 1, but the table is indexed from 0, so every packet lands on the next port\'s netdev. Protocols then fail in odd ways: LLDP reports the wrong neighbor, BGP sessions do not come up.',
      fix: 'Convert once, in one place: `netdev[meta_port - 1]` (after checking meta_port is in range), or build the table with the same numbering the metadata uses.',
    },
    quiz: [
      { q: 'Who creates the Linux netdev named Ethernet0 on a hardware SONiC switch?', options: ['The vendor driver, when orchagent creates a SAI host interface named Ethernet0', 'vlanmgrd with ip link add', 'systemd at boot', 'The kernel PCI core, one per chip'], answer: 0, explain: 'PortsOrch creates a SAI_HOSTIF of type NETDEV with the port\'s name; the vendor SAI and its driver create the netdev.' },
      { q: 'A routed transit packet goes from Ethernet4 to Ethernet8 on a hardware switch. How many times does the CPU handle it?', options: ['Never', 'Once', 'Twice', 'Once per hop in the route'], answer: 0, explain: 'Only trapped packets reach the CPU; transit traffic is forwarded inside the chip.' },
      { q: 'In the lesson program, what does the last line print?', options: ['rx arp_req from port 5: no host interface, dropped', 'rx arp_req from port 5 -> Ethernet0', 'rx lldp from port 0 -> Ethernet0', 'hostif: port 1 -> netdev Ethernet4'], answer: 0, explain: 'netdev[5] was never set, so it is a null pointer and the model drops the packet.' },
      { q: 'What is the longest host interface name SAI_HOSTIF_ATTR_NAME can hold?', options: ['15 characters', '16 characters', '31 characters', 'Unlimited'], answer: 0, explain: 'SAI_HOSTIF_NAME_SIZE is 16 bytes including the terminating zero.' },
    ],
    practical: { task: 'Which SAI object type does orchagent create so that a front-panel port gets a Linux netdev? (the word after SAI_OBJECT_TYPE_)', accept: ['hostif', 'sai_object_type_hostif'], hint: 'Host interface, shortened.', explain: 'SAI_OBJECT_TYPE_HOSTIF, with SAI_HOSTIF_ATTR_TYPE = SAI_HOSTIF_TYPE_NETDEV and SAI_HOSTIF_ATTR_NAME = the port name.' },
  }),
];
