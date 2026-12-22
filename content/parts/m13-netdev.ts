import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-netdev split into two parts. Kernel facts checked against Linux 6.1 (the kernel SONiC uses;
// include/linux/netdevice.h, net/core/dev.c, net/ethernet/eth.c) and the 7.0 headers on the course machine.
export const parts: Lesson[] = [
  L({
    id: 'm13-netdev.1', title: 'The network device: struct net_device',
    summary: 'Every network interface is one struct net_device in the kernel. **One interface = one net_device**, holding its name, ifindex, MTU, flags and features.',
    prerequisites: ['m13-netsrc', 'm3-struct'],
    intro: [
      'Every interface in `ip link` (eth0, lo, a veth, a VLAN device, a switch port) is one **struct net_device** in the kernel. It is an ordinary C struct, a very large one. It is the interface\'s ID card: everything the networking core needs to know about it.',
      'Learn these fields first. `name` is up to 16 bytes, such as "eth0". `ifindex` is the **ifindex**, a small number that identifies the interface (lo is 1). `mtu` holds the **MTU**, with its limits `min_mtu` and `max_mtu`. `flags` holds bits such as **IFF_UP**, "administratively up". `features` lists the offloads switched on, `dev_addr` is the MAC address, and `netdev_ops` points to the driver\'s callback table (the next part).',
      'A driver creates a device in two steps. First `alloc_etherdev(sizeof(struct my_priv))` allocates the net_device with room for the driver\'s own private struct right after it, and fills in Ethernet defaults; `netdev_priv(dev)` returns the address of that private area. Then `register_netdev(dev)` picks a name from the pattern "eth%d", assigns an ifindex and makes the device visible to `ip link`. `unregister_netdev()` and `free_netdev()` undo the two steps.',
      'Two kinds of state are kept apart. **Administrative state** is what you asked for: `ip link set eth0 up` sets IFF_UP. **Operational state** is whether traffic can pass: the driver reports **carrier** with `netif_carrier_on()` when the cable has a link and `netif_carrier_off()` when it is lost. `ip link` shows them as `UP` and `LOWER_UP`.',
    ],
    terms: [
      { term: 'struct net_device', meaning: 'The kernel object for one network interface: name, ifindex, MAC, MTU, flags, features, queues, statistics and the driver\'s ops table.' },
      { term: 'ifindex', meaning: 'A small integer that identifies an interface within its network namespace. lo is 1.' },
      { term: 'MTU', meaning: 'Maximum Transmission Unit: the largest layer-3 packet the device sends. 1500 by default on Ethernet.' },
      { term: 'IFF_UP', meaning: 'Bit 0x1 of dev->flags: the interface is administratively up.' },
      { term: 'Carrier', meaning: 'Link presence, reported by the driver with netif_carrier_on()/netif_carrier_off(). `ip link` shows it as LOWER_UP.' },
      { term: '`alloc_etherdev()` / `register_netdev()`', meaning: 'Allocate a net_device with Ethernet defaults and private space / make it visible to the system with a name and ifindex.' },
      { term: '`netdev_priv()`', meaning: 'Returns the address of the driver-private area allocated right after the net_device.' },
    ],
    program: { code: "// A user-space MODEL of struct net_device, not kernel code.\n#include <stdio.h>\n#include <string.h>\n\n#define IFF_UP 0x1                 // values from <linux/if.h>\n#define IFF_BROADCAST 0x2\n#define IFF_MULTICAST 0x1000\n\nstruct net_device { char name[16]; int ifindex; unsigned int flags, mtu, min_mtu, max_mtu; };\n\nint main(void) {\n    struct net_device dev;\n    dev.mtu = 1500; dev.min_mtu = 68; dev.max_mtu = 1500;   // ether_setup() defaults\n    dev.flags = IFF_BROADCAST | IFF_MULTICAST;\n    strcpy(dev.name, \"eth0\");      // register_netdev(): \"eth%d\" becomes eth0\n    dev.ifindex = 2;               // ... and the next free ifindex\n    printf(\"%s: ifindex %d mtu %u (min %u, max %u)\\n\", dev.name, dev.ifindex, dev.mtu, dev.min_mtu, dev.max_mtu);\n    printf(\"flags 0x%x, up: %s\\n\", dev.flags, (dev.flags & IFF_UP) ? \"yes\" : \"no\");\n    dev.flags |= IFF_UP;           // dev_open() sets this after ndo_open succeeds\n    printf(\"flags 0x%x, up: %s\\n\", dev.flags, (dev.flags & IFF_UP) ? \"yes\" : \"no\");\n    return 0;\n}\n", note: 'A user-space MODEL of a few net_device fields, not kernel code (kernel code cannot run here). The first lines do what ether_setup() does inside alloc_etherdev(); the next two do what register_netdev() does. Watch flags: 0x1002 is IFF_BROADCAST | IFF_MULTICAST, and the test `flags & IFF_UP` is 0 until the IFF_UP bit is set.' },
    internals: [
      '**Allocate.** In Linux 6.1, `alloc_etherdev(sizeof_priv)` is a macro for `alloc_etherdev_mqs(sizeof_priv, 1, 1)`: one TX and one RX queue. That calls `alloc_netdev_mqs(sizeof_priv, "eth%d", NET_NAME_ENUM, ether_setup, txqs, rxqs)`.',
      '**Set defaults.** `ether_setup()` (net/ethernet/eth.c) sets `mtu = ETH_DATA_LEN` (1500), `min_mtu = ETH_MIN_MTU` (68), `max_mtu = ETH_DATA_LEN` (1500), `addr_len = 6`, `flags = IFF_BROADCAST | IFF_MULTICAST`, the header ops and the broadcast address. A driver that supports jumbo frames must raise `max_mtu` itself.',
      '**Private area.** `netdev_priv(dev)` is pointer arithmetic. In 6.1 it returns `(char *)dev + ALIGN(sizeof(struct net_device), NETDEV_ALIGN)`. The private struct lives in the same allocation, so it is freed with the device.',
      '**Inspect (optional).** Many of these fields are visible from user space. `ip -d link show lo` (iproute2-6.1.0, on the course machine running Linux 7.0) printed `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000`, followed by `minmtu 0 maxmtu 0 ... numtxqueues 1 numrxqueues 1 gso_max_size 65536`. Each of those is a net_device field. A max_mtu of 0 means "no upper limit".',
    ],
    experiments: [
      'Example 1: after ether_setup(), `dev.flags` is 0x1002 (IFF_BROADCAST is 0x2, IFF_MULTICAST is 0x1000). `dev.flags |= IFF_UP;` makes it 0x1003. `|=` only sets bits, so the other bits are untouched.',
      'Example 2: on a device that kept the ether_setup() defaults, `ip link set eth0 mtu 9000` is refused with -EINVAL (the kernel\'s message is "mtu greater than device maximum"). 9000 is greater than max_mtu (1500). The driver must set max_mtu higher, for example 9000, when it allocates the device.',
      'Example 3: `<BROADCAST,MULTICAST,UP,LOWER_UP>` in `ip link` means IFF_UP is set and the driver reported carrier. `<BROADCAST,MULTICAST,UP>` with `state DOWN` means you brought it up but there is no link, for example no cable.',
      'In the program, add `dev.flags &= ~IFF_UP;` and a third printf. The device is down again and flags returns to 0x1002.',
    ],
    debug: {
      brief: 'A status tool should print "eth0 is up" after the IFF_UP bit is set, but it prints "eth0 is down (flags 0x1003)".',
      code: "// MODEL: a tool reports whether eth0 is up from its flags word.\n#include <stdio.h>\n\n#define IFF_UP 0x1\n#define IFF_BROADCAST 0x2\n#define IFF_MULTICAST 0x1000\n\nint main(void) {\n    unsigned int flags = IFF_BROADCAST | IFF_MULTICAST;   // ether_setup() defaults\n    flags |= IFF_UP;                                      // ip link set eth0 up\n    if (flags == IFF_UP)\n        printf(\"eth0 is up\\n\");\n    else\n        printf(\"eth0 is down (flags 0x%x)\\n\", flags);\n    return 0;\n}\n",
      hint: 'flags holds several bits at once. What does `==` compare?',
      rootCause: '`flags == IFF_UP` is true only if IFF_UP is the ONLY bit set. flags is 0x1003: IFF_UP plus IFF_BROADCAST and IFF_MULTICAST, so the comparison is false.',
      fix: 'Test the one bit with a mask: `if (flags & IFF_UP)`.',
    },
    quiz: [
      { q: 'What does alloc_etherdev() set dev->mtu to (Linux 6.1)?', options: ['1500', '9000', '65536', '0'], answer: 0, explain: 'ether_setup() sets mtu, and max_mtu, to ETH_DATA_LEN, 1500. 65536 is the loopback MTU.' },
      { q: 'A driver needs its own state (ring pointers, register base) for each device. Where does it keep it?', options: ['In the private area after the net_device, reached with netdev_priv(dev)', 'In a global array indexed by ifindex', 'In dev->name', 'In dev->flags'], answer: 0, explain: 'alloc_etherdev(sizeof(priv)) allocates the private area in the same block; netdev_priv(dev) returns its address.' },
      { q: '`ip link` shows `<BROADCAST,MULTICAST,UP,LOWER_UP>`. What does LOWER_UP mean?', options: ['The driver reported carrier: the link is present', 'The interface is administratively up', 'The device is in promiscuous mode', 'The MTU is below 1500'], answer: 0, explain: 'UP is the administrative IFF_UP flag; LOWER_UP is the operational state set by netif_carrier_on().' },
      { q: 'dev->flags is 0x1003. What is `dev->flags & 0x1`?', options: ['1', '0', '0x1003', '0x1002'], answer: 0, explain: 'The lowest bit of 0x1003 is set, so the mask leaves 1: IFF_UP is set.' },
    ],
    practical: { task: 'Which kernel function makes an allocated net_device visible to `ip link`, giving it a name and an ifindex?', accept: ['register_netdev', 'register_netdev()'], hint: 'Its name says it registers a net device.', explain: '`register_netdev(dev)` assigns the name (eth%d becomes eth0, eth1, ...) and the ifindex and announces the device; unregister_netdev() removes it.' },
  }),

  L({
    id: 'm13-netdev.2', title: 'Device callbacks: struct net_device_ops',
    summary: 'The core operates every driver through one table of ndo_ callbacks: ndo_open, ndo_stop, ndo_start_xmit, ndo_change_mtu and many more.',
    prerequisites: ['m13-netdev.1'],
    intro: [
      'The networking core never knows how a particular network card works. Each driver fills in a **struct net_device_ops**, a table of function pointers whose names start with `ndo_`, and stores its address in `dev->netdev_ops`. Think of it as a socket on the wall: the core plugs in, the driver supplies what is behind it. **The core calls the driver only through this table.**',
      'Know these four callbacks first. `ndo_open(dev)` runs when you bring the interface up: the driver allocates its rings and enables interrupts, and if it returns 0 the core sets IFF_UP. `ndo_stop(dev)` undoes that when the interface goes down. `ndo_start_xmit(skb, dev)` hands the driver one packet to send. `ndo_change_mtu(dev, new_mtu)` runs when the MTU changes.',
      '`ndo_start_xmit` returns a **netdev_tx_t**. `NETDEV_TX_OK` means the driver took the packet and now owns the skb; it frees it after the card reports the frame sent. `NETDEV_TX_BUSY` means "not taken, try again later". A well-written driver stops its queue before the ring fills, so it almost never needs BUSY.',
      'Callbacks a driver does not need stay NULL, and the core checks before calling. This is the C dispatch-table pattern at kernel scale: one core, hundreds of drivers, each plugged in by filling a table.',
    ],
    terms: [
      { term: 'struct net_device_ops', meaning: 'The driver\'s table of ndo_* function pointers, through which the core operates the device.' },
      { term: '`ndo_open` / `ndo_stop`', meaning: 'Called when the interface is brought up / down: set up or tear down rings and interrupts.' },
      { term: '`ndo_start_xmit`', meaning: 'Called to transmit one skb. Returns netdev_tx_t.' },
      { term: 'netdev_tx_t', meaning: 'The return type of ndo_start_xmit: NETDEV_TX_OK (0x00) or NETDEV_TX_BUSY (0x10).' },
      { term: '`ndo_change_mtu`', meaning: 'Optional callback for MTU changes. If present, the driver must store the new MTU itself.' },
    ],
    program: { realOnly: true, code: "// A user-space MODEL of struct net_device_ops, not kernel code.\n#include <stdio.h>\nenum netdev_tx { NETDEV_TX_OK = 0x00, NETDEV_TX_BUSY = 0x10 };   // as in <linux/netdevice.h>\nstruct net_device;\nstruct net_device_ops {                                           // the driver fills this in\n    int (*ndo_open)(struct net_device *dev);\n    enum netdev_tx (*ndo_start_xmit)(int len, struct net_device *dev);   // real 1st arg: struct sk_buff *\n};\nstruct net_device { unsigned int flags; int tx_packets; const struct net_device_ops *netdev_ops; };\nstatic int toy_open(struct net_device *dev) { (void)dev; printf(\"  toy: rings and IRQs on\\n\"); return 0; }\nstatic enum netdev_tx toy_xmit(int len, struct net_device *dev) {\n    dev->tx_packets++; printf(\"  toy: %d bytes to the TX ring\\n\", len); return NETDEV_TX_OK; }\nstatic const struct net_device_ops toy_ops = { .ndo_open = toy_open, .ndo_start_xmit = toy_xmit };\nstatic int xmit_one(int len, struct net_device *dev) {           // the core never names toy_xmit\n    if (!(dev->flags & 0x1)) return -100;                         // -ENETDOWN: IFF_UP is clear\n    return dev->netdev_ops->ndo_start_xmit(len, dev);\n}\nint main(void) {\n    struct net_device dev = { 0, 0, &toy_ops };\n    printf(\"xmit while down: %d\\n\", xmit_one(60, &dev));\n    if (dev.netdev_ops->ndo_open(&dev) == 0) dev.flags |= 0x1;    // dev_open(): IFF_UP after success\n    int rc = xmit_one(60, &dev);\n    printf(\"xmit while up: %d, tx_packets %d\\n\", rc, dev.tx_packets);\n    return 0;\n}\n", note: 'A user-space MODEL of an ops table, not kernel code. It is compiled with gcc because the in-browser simulator does not support calls through function pointers. Watch xmit_one: it is the "core" and it never names toy_xmit; it calls whatever function dev->netdev_ops->ndo_start_xmit points to. Before IFF_UP is set it refuses with -100 (-ENETDOWN). The model passes a length instead of an skb.' },
    internals: [
      '**The table.** Excerpt of the real table (Linux 6.1 `include/linux/netdevice.h`, not runnable here; most members left out):\n```\nstruct net_device_ops {\n\tint\t\t\t(*ndo_init)(struct net_device *dev);\n\tvoid\t\t\t(*ndo_uninit)(struct net_device *dev);\n\tint\t\t\t(*ndo_open)(struct net_device *dev);\n\tint\t\t\t(*ndo_stop)(struct net_device *dev);\n\tnetdev_tx_t\t\t(*ndo_start_xmit)(struct sk_buff *skb,\n\t\t\t\t\t\t  struct net_device *dev);\n\t…\n\tint\t\t\t(*ndo_change_mtu)(struct net_device *dev,\n\t\t\t\t\t\t  int new_mtu);\n\t…\n};\n\nenum netdev_tx {\n\t__NETDEV_TX_MIN\t = INT_MIN,\t/* make sure enum is signed */\n\tNETDEV_TX_OK\t = 0x00,\t/* driver took care of packet */\n\tNETDEV_TX_BUSY\t = 0x10,\t/* driver tx path was busy*/\n};\ntypedef enum netdev_tx netdev_tx_t;\n```',
      '**Open.** In Linux 6.1 net/core/dev.c, `__dev_open()` calls `ops->ndo_validate_addr` and then `ops->ndo_open`. It sets `dev->flags |= IFF_UP` only if they succeeded.',
      '**Change the MTU.** `dev_set_mtu()` first checks `min_mtu <= new_mtu <= max_mtu` (a max_mtu of 0 means no limit) and returns -EINVAL otherwise. Then `__dev_set_mtu()` calls `ops->ndo_change_mtu` if the driver has one. If not, it stores the value itself with `WRITE_ONCE(dev->mtu, new_mtu)`.',
      '**Other tables.** More tables hang off the same device. `dev->ethtool_ops` is what the ethtool command talks to: link settings, ring sizes, statistics. `dev->header_ops` builds the link-layer header; eth_header_ops for Ethernet.',
    ],
    experiments: [
      'Example 1: `ip link set eth0 up` makes the core call `dev->netdev_ops->ndo_open(dev)`. If the driver returns -ENOMEM because it could not allocate its rings, IFF_UP is not set and ip prints the error.',
      'Example 2: in the program, the first xmit_one returns -100 without calling the driver, because IFF_UP is clear. After ndo_open succeeds, the same call reaches toy_xmit and returns 0, NETDEV_TX_OK, and tx_packets becomes 1.',
      'Example 3: a driver with no MTU limits in hardware leaves `.ndo_change_mtu` NULL. `ip link set eth0 mtu 1400` then just stores 1400 in dev->mtu after the range check. No driver code runs.',
      'In the program, add an `ndo_stop` member and a `toy_stop` function, and call it before the last printf. Clear IFF_UP afterwards and call xmit_one again. Predict the return value.',
    ],
    debug: {
      brief: 'A driver\'s MTU callback reprograms the hardware for 9000-byte packets and returns 0. dev_set_mtu reports success, but the device still shows mtu 1500, so the stack keeps building 1500-byte packets. (In this model the core calls the driver\'s function directly, because the simulator has no function pointers; `has_change_mtu` stands for "ndo_change_mtu is not NULL".)',
      code: "// MODEL: the core's dev_set_mtu() and a driver's change_mtu callback (called directly here).\n#include <stdio.h>\n\nstruct net_device { unsigned int mtu, min_mtu, max_mtu, hw_frame_limit; int has_change_mtu; };\n\nint toy_change_mtu(struct net_device *dev, int new_mtu) {\n    dev->hw_frame_limit = (unsigned int)new_mtu + 18;   // MTU + 14 (Ethernet) + 4 (FCS)\n    printf(\"toy: hardware accepts frames up to %u bytes\\n\", dev->hw_frame_limit);\n    return 0;\n}\n\nint dev_set_mtu(struct net_device *dev, int new_mtu) {\n    if (new_mtu < (int)dev->min_mtu || new_mtu > (int)dev->max_mtu) return -22;   // -EINVAL\n    if (dev->has_change_mtu) return toy_change_mtu(dev, new_mtu);   // the driver takes over\n    dev->mtu = (unsigned int)new_mtu;\n    return 0;\n}\n\nint main(void) {\n    struct net_device dev = { 1500, 68, 9000, 1518, 1 };\n    printf(\"dev_set_mtu(9000) returned %d\\n\", dev_set_mtu(&dev, 9000));\n    printf(\"eth0: mtu %u\\n\", dev.mtu);                 // what ip link would report\n    return 0;\n}\n",
      hint: 'When the driver provides ndo_change_mtu, who stores the new value in dev->mtu?',
      rootCause: 'When the callback exists, the core hands the whole job to the driver and does not store the MTU itself. toy_change_mtu updated the hardware limit but never wrote dev->mtu, so the core and `ip link` still see 1500 while the card accepts 9018-byte frames.',
      fix: 'Store the value in the callback after programming the hardware: `dev->mtu = new_mtu;` (in the kernel, `WRITE_ONCE(dev->mtu, new_mtu);`). Or drop the callback if no hardware programming is needed.',
    },
    quiz: [
      { q: 'You run `ip link set eth0 up`. Which driver callback runs?', options: ['ndo_open', 'ndo_start_xmit', 'ndo_change_mtu', 'ndo_stop'], answer: 0, explain: 'The core\'s __dev_open() calls ndo_open, and sets IFF_UP only if it returns 0.' },
      { q: 'ndo_start_xmit returns NETDEV_TX_OK. Who must free the skb?', options: ['The driver, normally after the card reports the frame sent', 'The core, immediately', 'The sending socket', 'Nobody: skbs are never freed'], answer: 0, explain: 'NETDEV_TX_OK transfers ownership of the skb to the driver.' },
      { q: 'What is the value of NETDEV_TX_BUSY (Linux 6.1)?', options: ['0x10', '0x00', '-1', '-EBUSY'], answer: 0, explain: 'enum netdev_tx defines NETDEV_TX_OK = 0x00 and NETDEV_TX_BUSY = 0x10.' },
      { q: 'A driver leaves .ndo_change_mtu NULL. What does the core do on an MTU change within min_mtu..max_mtu?', options: ['Stores the new value in dev->mtu itself', 'Refuses with -EOPNOTSUPP', 'Crashes calling a NULL pointer', 'Calls ndo_open again'], answer: 0, explain: '__dev_set_mtu() calls the callback if there is one, otherwise it does WRITE_ONCE(dev->mtu, new_mtu).' },
    ],
    practical: { task: 'Name the net_device_ops callback the core calls to hand one packet to the driver for transmission.', accept: ['ndo_start_xmit', 'ndo_start_xmit()', '.ndo_start_xmit'], hint: 'Its name says "start transmit".', explain: '`ndo_start_xmit(skb, dev)` is called (through netdev_start_xmit()) from dev_hard_start_xmit() for every skb the device sends.' },
  }),
];
