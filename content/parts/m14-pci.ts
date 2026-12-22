import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-pci split into 4 one-idea lessons: PCI addressing, PCIe links, configuration space, BARs.
// All programs are simulated user-space models (byte arrays, a fake BAR). Captured output (lspci, sysfs)
// comes from the course VM: QEMU/KVM guest, Ubuntu 24.04, Linux 7.0.0-43-generic, pciutils 3.10.0, normal user.
// Kernel names (PCI_DEVFN, PCI_SLOT, PCI_FUNC, pci_read_config_dword, pci_resource_start/len, PCI_* offsets)
// were checked against the Linux 7.0 headers in /lib/modules/7.0.0-43-generic/build.
export const parts: Lesson[] = [
  L({
    id: 'm14-pci.1', title: 'PCI: buses, devices and functions',
    summary: 'Every PCI function has an address made of four numbers: domain, bus, device and function. Linux writes it as 0000:01:00.0.',
    prerequisites: ['m14-probe', 'm1-endian'],
    intro: [
      '**PCI** (Peripheral Component Interconnect) is how network cards, storage controllers, USB controllers and graphics chips connect to the CPU. Software sees PCI as a tree of **buses**. Each bus has up to 32 **device** slots, and each device has up to 8 functions. **A function is what Linux treats as one device: it gets its own driver.**',
      'A function is named by its address, **domain:bus:device.function**. The bus:device.function part is the **BDF**, and Linux adds a **domain** in front. `0000:01:00.0` is domain 0, bus 1, device 0, function 0. The numbers are hex: bus 0x00–0xff, device 0x00–0x1f, function 0–7. Inside the kernel, device and function share one byte, the **devfn**.',
      'One chip can provide several functions at the same device number. On the course VM, `lspci -s 00:1f` lists three: `00:1f.0 ISA bridge`, `00:1f.2 SATA controller` and `00:1f.3 SMBus`, all parts of one Intel ICH9 chip. Each is a separate PCI function with its own driver. The list differs on every machine.',
      'At boot the kernel walks the buses. This **enumeration** tries each address; where nothing answers, the read returns all ones (0xFFFF) and the address is skipped. Every function found becomes a `struct pci_dev` and is matched against the drivers\' ID tables, as m14-probe showed.',
    ],
    terms: [
      { term: 'PCI', meaning: 'Peripheral Component Interconnect: the standard interconnect for add-in and on-chip devices.' },
      { term: 'Function', meaning: 'One PCI device as software sees it, with its own address, configuration and driver.' },
      { term: 'BDF', meaning: 'Bus:device.function, the address of a PCI function. Linux adds a domain in front: 0000:01:00.0.' },
      { term: 'Domain', meaning: 'A group of up to 256 PCI buses, also called a segment. Most PCs have one: domain 0000.' },
      { term: 'devfn', meaning: 'Linux\'s one-byte encoding of device and function: device << 3 | function.' },
      { term: 'Enumeration', meaning: 'Scanning the PCI buses at boot to find every function present.' },
    ],
    program: { code: `#include <stdio.h>

// Linux keeps the bus in one byte and device + function in another,
// called devfn: device in bits 7..3, function in bits 2..0.
int main(void) {
    unsigned bus[4]   = {0x00, 0x00, 0x00, 0x01};
    unsigned devfn[4] = {0xf8, 0xfa, 0xfb, 0x00};
    for (int i = 0; i < 4; i++) {
        unsigned dev = (devfn[i] >> 3) & 0x1f;   // like PCI_SLOT(devfn)
        unsigned fn  = devfn[i] & 0x07;          // like PCI_FUNC(devfn)
        printf("devfn 0x%02x -> 0000:%02x:%02x.%u\\n", devfn[i], bus[i], dev, fn);
    }
    printf("per domain: %d buses x %d devices x %d functions\\n", 256, 32, 8);
    return 0;
}
`, note: 'The table holds the addresses of the three ICH9 functions on the course VM and of its network card. Step the loop: the top 5 bits of devfn give the device, the low 3 bits the function. 0xf8, 0xfa and 0xfb all have device 0x1f: one chip, three functions.' },
    internals: [
      '**Encode.** The kernel macros that split devfn are in include/uapi/linux/pci.h (Linux 7.0): `PCI_DEVFN(slot, func)` is `(((slot) & 0x1f) << 3) | ((func) & 0x07)`, `PCI_SLOT(devfn)` is `((devfn) >> 3) & 0x1f` and `PCI_FUNC(devfn)` is `(devfn) & 0x07`. Add the bus byte and 16 bits identify any function inside one domain: 256 × 32 × 8 = 65 536 possible functions.',
      '**Probe functions.** Function numbers need not be consecutive: device 0x1f on the course VM has functions 0, 2 and 3 but no function 1. A device with more than one function says so in its configuration (the next parts show where), so the kernel probes functions 1 to 7 only when function 0 says they may exist.',
      '**Show.** Linux shows every function as a directory named by its full address under /sys/bus/pci/devices (for example /sys/bus/pci/devices/0000:01:00.0), and `lspci` reads those directories. Domains other than 0000 appear on large servers with several PCI host bridges.',
    ],
    experiments: [
      'Example 1: devfn 0xfb is binary 11111 011. The top five bits are 0x1f and the low three are 3, so on bus 0 the address is 00:1f.3: the SMBus controller on the course VM.',
      'Example 2: devfn 0x08 is binary 00001 000: device 1, function 0, so bus 0 gives 00:01.0. On the course VM that is the VGA controller (Virtio GPU).',
      'Example 3: `lspci -s 00:1f` lists every function of device 0x1f on bus 0. On the course VM it prints three lines, for 1f.0, 1f.2 and 1f.3: a slot filter without a function matches all of them.',
      'Run `ls /sys/bus/pci/devices` on a Linux machine. Every entry is one function. How many share the same bus and device numbers?',
      'Add devfn 0x10 on bus 2 to the table. Predict the printed address before you run it.',
    ],
    debug: {
      brief: 'This decoder should print `0000:00:1f.3` for devfn 0xfb, but it prints a function number that PCI cannot have. Run it.',
      code: `#include <stdio.h>

int main(void) {
    unsigned devfn = 0xfb;
    unsigned dev = devfn >> 4;
    unsigned fn  = devfn & 0x0f;
    printf("0000:00:%02x.%u\\n", dev, fn);
    return 0;
}
`,
      hint: 'How many bits does the function number have?',
      rootCause: 'The function number has 3 bits (0 to 7) and the device number has 5. The code splits the byte 4 + 4, so it prints device 0x0f and function 11 (0000:00:0f.11), which does not exist.',
      fix: 'unsigned dev = (devfn >> 3) & 0x1f; unsigned fn = devfn & 0x07;',
    },
    quiz: [
      { q: 'What does the address `0000:01:00.0` mean?', options: ['Domain 0, bus 1, device 0, function 0', 'Bus 0, device 1, function 0, BAR 0', 'Vendor 0000, device 0100', 'Domain 1, bus 0, device 0, function 0'], answer: 0, explain: 'The format is domain:bus:device.function, with every number in hex.' },
      { q: 'How many functions can one PCI device number have?', options: ['8', '32', '256', '16'], answer: 0, explain: 'The function number has 3 bits: 0 to 7. The device number has 5 bits (32 devices per bus).' },
      { q: 'devfn is 0x1a. What are the device and function?', options: ['Device 0x03, function 2', 'Device 0x01, function 10', 'Device 0x1a, function 0', 'Device 0x0d, function 0'], answer: 0, explain: '0x1a = binary 00011 010: the top 5 bits are 3 and the low 3 bits are 2.' },
      { q: 'During enumeration, what does the kernel read at an address where no device is present?', options: ['All ones (0xFFFF)', 'All zeros', 'A random value', 'It gets a segmentation fault'], answer: 0, explain: 'Nothing drives the bus, so the read completes with all ones; a vendor ID of 0xFFFF means "no device here".' },
    ],
    practical: { task: 'A function on bus 2 has devfn 0x0a. Write its full address in Linux form (domain:bus:device.function).', accept: ['0000:02:01.2', '02:01.2'], hint: '0x0a is binary 00001 010.', explain: 'The top 5 bits give device 1 and the low 3 bits give function 2, so the address is 0000:02:01.2.' },
  }),

  L({
    id: 'm14-pci.2', title: 'PCIe: links, lanes and packets',
    summary: 'PCI Express keeps the PCI programming model but carries every access as a packet over point-to-point serial links.',
    prerequisites: ['m14-pci.1'],
    intro: [
      'Classic PCI was a shared parallel bus: all devices used the same wires and took turns. **PCI Express (PCIe)** gives each device a private line instead, built from two pieces, **link / lane**. A link is a point-to-point serial connection between exactly two components. It bundles 1, 2, 4, 8 or 16 lanes (written x1, x4, x16…), and each lane has one signal pair per direction, so a link sends and receives at the same time. A lane\'s raw rate is given in **GT/s** (gigatransfers per second).',
      'The tree starts at a **root complex / root port**: the root complex sits in the CPU or chipset, and each of its root ports starts one link. Optional **switches** fan links out, and the device at the far end of a link is an **endpoint**. On the course VM, `lspci` shows a row of `QEMU PCIe Root port` functions at 00:02.x and 00:03.x, and the network card sits behind one of them at 01:00.0.',
      'Software sees almost no difference. **PCIe keeps the same bus/device/function addresses and the same configuration header**, so the same kernel PCI code, drivers and `lspci` work for both. What changes is underneath: every read or write travels as a packet, a **TLP** (transaction layer packet).',
    ],
    terms: [
      { term: 'PCIe', meaning: 'PCI Express: the serial, packet-based successor of PCI, with the same software model.' },
      { term: 'Link / lane', meaning: 'A link joins two components and has 1 to 16 lanes; each lane is one signal pair per direction.' },
      { term: 'Root complex / root port', meaning: 'Where the PCIe tree starts, in the CPU or chipset; each root port starts one link.' },
      { term: 'Endpoint', meaning: 'A PCIe device at the end of a link, such as a network card or SSD.' },
      { term: 'TLP', meaning: 'Transaction layer packet: one read request, write, or completion carried over a PCIe link.' },
      { term: 'GT/s', meaning: 'Gigatransfers per second: the raw bit rate of one lane, before encoding overhead.' },
    ],
    program: { code: `#include <stdio.h>

// Bandwidth of one direction of a PCIe link, from the raw rate of a lane
// (in megatransfers/s, one bit each) and the line encoding.
int main(void) {
    const char *gen[4] = {"1.0", "2.0", "3.0", "4.0"};
    int rate[4]  = {2500, 5000, 8000, 16000};   // MT/s per lane
    int data[4]  = {8, 8, 128, 128};            // data bits ...
    int coded[4] = {10, 10, 130, 130};          // ... per coded bits sent
    for (int g = 0; g < 4; g++) {
        int lane = rate[g] * data[g] / coded[g] / 8;    // MB/s per lane
        printf("PCIe %s  x1 %5d MB/s  x4 %5d MB/s  x16 %6d MB/s\\n",
               gen[g], lane, lane * 4, lane * 16);
    }
    return 0;
}
`, note: 'Watch lane for each generation: multiply first, then divide (integer division would turn 8 / 10 into 0). PCIe 3.0 nearly doubles 2.0 although its rate grows only from 5000 to 8000, because its encoding wastes much less. The numbers are per direction and before packet overhead (1 MB = 1 000 000 bytes, rounded down).' },
    internals: [
      '**Train.** At power-up the two ends of a link agree on the widest width and fastest rate both support, so a x16 card in a slot wired as x4 runs as x4. Linux shows the result in sysfs. On the course VM, /sys/bus/pci/devices/0000:01:00.0/current_link_speed reads `2.5 GT/s PCIe` and current_link_width reads `1`, while root port 00:02.0 reports max_link_speed `16.0 GT/s PCIe`. These are virtual QEMU links; a real machine shows different values. (`lspci -vv` prints LnkCap/LnkSta lines only for root, because they come from the part of configuration space that normal users cannot read.)',
      '**Encode.** Rates per lane are 2.5, 5, 8 and 16 GT/s for PCIe 1.0, 2.0, 3.0 and 4.0 (5.0 doubles again to 32 GT/s). 1.0 and 2.0 send every 8 data bits as 10 bits on the wire (8b/10b, 20% overhead); 3.0 and later use 128b/130b. Each TLP also carries a header and a checksum, so real data throughput is lower than the program\'s numbers.',
      '**Transfer.** A memory read becomes a **non-posted** request TLP: the device must send back a completion TLP carrying the data, and the CPU waits for that round trip. A memory write is **posted**: it carries the data, no completion comes back, and the CPU does not wait. That is why reading a device register is much slower than writing one (m14-mmio returns to it).',
    ],
    experiments: [
      'Example 1: an SSD on a PCIe 3.0 x4 link gets 984 MB/s per lane × 4 = 3936 MB/s in each direction, the line the program prints for 3.0 x4.',
      'Example 2: PCIe 2.0 has 5000 MT/s and 8b/10b: 5000 × 8 / 10 / 8 = 500 MB/s per lane. PCIe 3.0: 8000 × 128 / 130 / 8 = 984 (rounded down). The rate grew 1.6×, the bandwidth almost 2×.',
      'Example 3: a x16 graphics card in a slot with only four lanes connected trains to x4 and gets a quarter of its x16 bandwidth. It still works, only more slowly: link training picked the width both ends support.',
      'Run `cat /sys/bus/pci/devices/*/current_link_width` on a Linux machine. Which devices use more than one lane?',
      'Add PCIe 5.0 (32000 MT/s, 128b/130b) to the arrays. Does int still hold rate × data? (32000 × 128 = 4 096 000.)',
    ],
    debug: {
      brief: 'This program should print 250 MB/s for one PCIe 1.0 lane, but it prints 0. Run it.',
      code: `#include <stdio.h>

int main(void) {
    int rate = 2500, data = 8, coded = 10;    // PCIe 1.0, 8b/10b
    int lane = rate * (data / coded) / 8;
    printf("PCIe 1.0 x1: %d MB/s\\n", lane);
    return 0;
}
`,
      hint: 'Work out data / coded by itself, in integer arithmetic.',
      rootCause: 'data / coded is 8 / 10 in int arithmetic, which is 0, so the whole product is 0. The encoding ratio is a fraction, and integer division throws the fraction away before it is used.',
      fix: 'Multiply first, divide last: int lane = rate * data / coded / 8;',
    },
    quiz: [
      { q: 'What is a PCIe lane?', options: ['One signal pair in each direction, so it sends and receives at once', 'A shared parallel bus that all devices take turns on', 'A number in the BDF address', 'A slot on the motherboard that holds one card'], answer: 0, explain: 'A lane is a pair of one-way serial connections. A link bundles 1 to 16 lanes.' },
      { q: 'Which of these makes the CPU wait for a completion packet from the device?', options: ['A memory read', 'A memory write', 'Both', 'Neither'], answer: 0, explain: 'Reads are non-posted: the data comes back in a completion TLP. Writes are posted and need no reply.' },
      { q: 'Using the program\'s numbers, how much bandwidth does a PCIe 2.0 x8 link have in one direction?', options: ['4000 MB/s', '500 MB/s', '7872 MB/s', '5000 MB/s'], answer: 0, explain: 'PCIe 2.0 gives 500 MB/s per lane; 8 lanes give 4000 MB/s.' },
      { q: 'Why do lspci and PCI drivers work on PCIe without changes?', options: ['PCIe keeps the same addresses and configuration header as PCI', 'PCIe devices pretend to be USB devices', 'The kernel translates every PCIe packet into PCI bus signals', 'They do not: PCIe needs a different driver API'], answer: 0, explain: 'The software model (BDF addresses, configuration space, BARs) is the same; only the transport underneath changed.' },
    ],
    practical: { task: 'Using the program\'s method, how many MB/s does a PCIe 4.0 x4 link carry in one direction? (number only)', accept: ['7876', '7876 mb/s'], hint: 'The program prints 1969 MB/s per lane for PCIe 4.0.', explain: '16000 × 128 / 130 / 8 = 1969 MB/s per lane (rounded down), and 4 lanes give 7876 MB/s.' },
  }),

  L({
    id: 'm14-pci.3', title: 'Configuration space',
    summary: 'Every PCI function has a configuration space. Its first 64 bytes are a standard header that says who made the device, what it is and how it is set up.',
    prerequisites: ['m14-pci.2'],
    intro: [
      'Every function carries a small block of registers called **configuration space**: 256 bytes on PCI, 4096 bytes on PCIe. Think of it as the ID card the device shows at the door. The first 64 bytes are the **standard header**, laid out the same way on every device, so **the kernel can identify any device before any driver is loaded**.',
      'The header fields sit at fixed offsets. The **vendor ID / device ID** are at 0x00 and 0x02 (16 bits each), the **command register** at 0x04 and the **status** register at 0x06 (16 bits each), the revision at 0x08, the three-byte **class code** at 0x09–0x0B, the **header type** at 0x0E, and the first Base Address Register at 0x10 (the next part). Multi-byte fields are **little-endian**: the low byte comes first, as m1-endian showed.',
      'The class code says what kind of device it is: byte 0x0B is the base class, 0x0A the subclass and 0x09 the programming interface. 02 00 00 means "Ethernet controller", which `lspci -nn` prints as `[0200]`.',
      'On the course VM a normal user can read the first 64 bytes of /sys/bus/pci/devices/0000:01:00.0/config; the kernel hides the rest. The program decodes the first 16 of those bytes, copied into an array.',
    ],
    terms: [
      { term: 'Configuration space', meaning: 'Per-function registers (256 bytes on PCI, 4096 on PCIe) used to identify and set up the device.' },
      { term: 'Standard header', meaning: 'The first 64 bytes of configuration space, laid out the same way on every function.' },
      { term: 'Vendor ID / device ID', meaning: '16-bit numbers for the maker (assigned by PCI-SIG) and for the product.' },
      { term: 'Class code', meaning: 'Three bytes giving the device type: base class, subclass, programming interface.' },
      { term: 'Command register', meaning: 'Bits that turn on I/O decoding (bit 0), memory decoding (bit 1) and bus mastering (bit 2).' },
      { term: 'Header type', meaning: 'Byte 0x0E: bits 6..0 give the header layout (0 = endpoint, 1 = PCI-to-PCI bridge); bit 7 = multi-function device.' },
    ],
    lab: { id: 'm14-bar', caption: 'Point at the captured bytes to see each header field and its offset: vendor and device ID, command, status, class code and header type. Check each decoded value against the program\'s output.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// First 16 bytes of /sys/bus/pci/devices/0000:01:00.0/config on the
// course VM (a virtio network card), copied into an array.
static const uint8_t cfg[16] = {
    0xf4, 0x1a, 0x41, 0x10, 0x07, 0x05, 0x10, 0x00,
    0x01, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00,
};

static unsigned rd16(int off) { return (unsigned)(cfg[off] | cfg[off + 1] << 8); }

int main(void) {
    printf("vendor ID   0x00: 0x%04x\\n", rd16(0x00));
    printf("device ID   0x02: 0x%04x\\n", rd16(0x02));
    printf("command     0x04: 0x%04x\\n", rd16(0x04));
    printf("status      0x06: 0x%04x\\n", rd16(0x06));
    printf("revision    0x08: 0x%02x\\n", cfg[0x08]);
    printf("class code  0x0b-0x09: %02x %02x %02x\\n", cfg[0x0b], cfg[0x0a], cfg[0x09]);
    printf("header type 0x0e: 0x%02x\\n", cfg[0x0e]);
    return 0;
}
`, note: 'rd16 joins two bytes little-endian: the byte at the lower offset is the low half. f4 1a becomes 0x1af4 (Red Hat\'s virtio vendor ID) and 41 10 becomes 0x1041 (virtio network device), matching `[1af4:1041]` in lspci -nn. The class code is printed high byte first: 02 00 00, an Ethernet controller.' },
    internals: [
      '**Reach.** PCIe defines **ECAM**, a memory window in which function (bus, device, function) has its 4 KiB at base + (bus << 20 | device << 15 | function << 12); 256 buses need a 256 MiB window. The course VM\'s /proc/iomem lists a `PCI ECAM 0000 [bus 00-ff]` region (normal users see its address as zeros). Older x86 systems use two I/O ports, 0xCF8 (address) and 0xCFC (data), which reach only the first 256 bytes.',
      '**Read.** Drivers never do either themselves. They call `pci_read_config_word(pdev, offset, &val)` or `pci_read_config_dword()` (include/linux/pci.h, Linux 7.0). The offsets are named in include/uapi/linux/pci_regs.h: PCI_VENDOR_ID 0x00, PCI_DEVICE_ID 0x02, PCI_COMMAND 0x04, PCI_STATUS 0x06, PCI_CLASS_PROG 0x09, PCI_CLASS_DEVICE 0x0a, PCI_HEADER_TYPE 0x0e, PCI_BASE_ADDRESS_0 0x10, PCI_CFG_SPACE_SIZE 256, PCI_CFG_SPACE_EXP_SIZE 4096.',
      '**Decode.** The command value 0x0507 has bits 0 (I/O decoding), 1 (memory decoding), 2 (bus master), 8 (SERR# reporting) and 10 (INTx disable) set; `lspci -vv` on the course VM prints it as `Control: I/O+ Mem+ BusMaster+ … SERR+ … DisINTx+`. The status value 0x0010 has bit 4 set: the function has a **capability list**, a linked list of optional features whose first offset is the byte at 0x34. Capabilities live at 0x40–0xFF; PCIe adds extended capabilities from offset 0x100 up to 0xFFF.',
      '**Restrict.** /sys/bus/pci/devices/<address>/config is readable by everyone, but the kernel returns only the 64-byte header to non-root readers (`wc -c` on the course VM gives 64). Root sees 256 or 4096 bytes. That is why `lspci -v` as a normal user prints `Capabilities: <access denied>`.',
    ],
    experiments: [
      'Example 1: the bytes at offset 0x00 are `f4 1a`. Little-endian puts the low byte first, so the vendor ID is 0x1af4, not 0xf41a. 0x1af4 is the ID used by virtio devices.',
      'Example 2: the class bytes at 0x09, 0x0A, 0x0B are `00 00 02`. Base class 0x02 is "network controller" and subclass 0x00 is "Ethernet", so `lspci -nn` prints `Ethernet controller [0200]`.',
      'Example 3: the header type byte of 00:1f.0 on the course VM is 0x80. Bits 6..0 are 0 (an ordinary endpoint header) and bit 7 is 1: the device has more than one function. So the kernel also probes 1f.1 to 1f.7, and finds 1f.2 and 1f.3.',
      'Run `xxd -l 64 /sys/bus/pci/devices/0000:00:00.0/config` on a Linux machine and decode the vendor ID, device ID and class code by hand. Compare with `lspci -nn -s 00:00.0`.',
      'Change the program to also print the byte at offset 0x0e as two parts: layout (cfg[0x0e] & 0x7f) and multi-function (cfg[0x0e] >> 7).',
    ],
    debug: {
      brief: 'This program should print the vendor ID `0x1af4` (lspci shows [1af4:1041]), but it prints `0xf41a`. Run it.',
      code: `#include <stdio.h>
#include <stdint.h>

static const uint8_t cfg[4] = {0xf4, 0x1a, 0x41, 0x10};

static unsigned rd16(int off) { return (unsigned)(cfg[off] << 8 | cfg[off + 1]); }

int main(void) {
    printf("vendor 0x%04x device 0x%04x\\n", rd16(0), rd16(2));
    return 0;
}
`,
      hint: 'Which byte of a little-endian 16-bit field is the low byte?',
      rootCause: 'Configuration space is little-endian: the byte at the lower offset is the low byte. rd16 puts it in the high byte instead (a big-endian read), so 0x1af4 becomes 0xf41a and 0x1041 becomes 0x4110.',
      fix: 'return (unsigned)(cfg[off] | cfg[off + 1] << 8);',
    },
    quiz: [
      { q: 'At which offset is the 16-bit device ID?', options: ['0x02', '0x00', '0x04', '0x0e'], answer: 0, explain: 'Vendor ID 0x00, device ID 0x02, command 0x04, status 0x06.' },
      { q: 'The bytes at offsets 0x09, 0x0A, 0x0B are `00 06 01`. What is the base class?', options: ['0x01', '0x00', '0x06', '0x0106'], answer: 0, explain: 'The base class is the byte at 0x0B (0x01, mass storage) and the subclass is at 0x0A (0x06, SATA): lspci shows [0106].' },
      { q: 'The header type byte is 0x80. What does it say?', options: ['A multi-function device with an ordinary endpoint header', 'A PCI-to-PCI bridge', 'A device with 128 functions', 'A single-function CardBus bridge'], answer: 0, explain: 'Bit 7 = 1 means multi-function; bits 6..0 = 0 means the endpoint (type 0) layout.' },
      { q: 'How large is the configuration space of one PCIe function?', options: ['4096 bytes', '256 bytes', '64 bytes', '64 KiB'], answer: 0, explain: 'PCI has 256 bytes; PCIe extends it to 4096. The standard header is the first 64 bytes of either.' },
    ],
    practical: { task: 'At which offset of configuration space is the header type byte? (hex)', accept: ['0x0e', '0xe', '0e', 'e', '14'], hint: 'It comes just before the first BAR at 0x10, after two other one-byte fields at 0x0C and 0x0D.', explain: 'PCI_HEADER_TYPE is 0x0E (decimal 14).' },
  }),

  L({
    id: 'm14-pci.4', title: 'BARs: where the registers are, and how big',
    summary: 'A Base Address Register holds the address and type of one of the device\'s register windows. Writing all ones to it reveals the window\'s size.',
    prerequisites: ['m14-pci.3'],
    intro: [
      'A device\'s own registers are not in configuration space. They sit in **windows** in the CPU\'s memory address space (or in x86 I/O port space). Each **Base Address Register (BAR)** is a signpost holding the start address of one window. An endpoint header has six BAR slots, at offsets 0x10, 0x14, 0x18, 0x1C, 0x20 and 0x24.',
      'The low bits of a BAR are flags, and bit 0 picks the kind: **memory BAR / I/O BAR**. Bit 0 = 1 means an I/O BAR (bits 1..0 are flags). Bit 0 = 0 means a memory BAR: bits 2..1 give the type (00 = 32-bit address, 10 = 64-bit) and bit 3 means **prefetchable** (reading has no side effects). A **64-bit BAR** uses two slots: the next slot holds the upper 32 bits of the address.',
      'The window\'s size is not stored anywhere. Software finds it by **BAR sizing**: save the BAR, write all ones (0xFFFFFFFF), read it back, restore the saved value. Then clear the flag bits, invert and add one: **size = ~value + 1**. The program models a device that answers this way.',
    ],
    terms: [
      { term: 'BAR', meaning: 'Base Address Register: start address and type of one of the device\'s register or memory windows.' },
      { term: 'Memory BAR / I/O BAR', meaning: 'A window in memory address space (bit 0 = 0) or in x86 I/O port space (bit 0 = 1).' },
      { term: 'Prefetchable', meaning: 'BAR bit 3: reads have no side effects, so the window may be read ahead or combined.' },
      { term: '64-bit BAR', meaning: 'A memory BAR with type bits 10; it takes two slots, the second holding the upper 32 address bits.' },
      { term: 'BAR sizing', meaning: 'Write all ones, read back, mask the flag bits, invert and add one to get the window size.' },
    ],
    lab: { id: 'm14-bar', caption: 'Check the decoded BARs of the captured device against lspci, then step through BAR sizing for the captured 4 KiB BAR, the 16 KiB 64-bit BAR, or an example BAR whose type and size you choose.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// MODEL of two BAR slots. The device keeps its flag bits fixed and the
// address bits below its window size fixed at 0, so whatever is written,
// those bits read back the same.
static const uint32_t addr_bits[2] = {0xfffff000u, 0xffffc000u};  // 4 KiB, 16 KiB
static const uint32_t flag_bits[2] = {0x0u, 0x8u};    // 32-bit; 32-bit prefetchable
static uint32_t bar[2] = {0xfe880000u, 0xfe884008u};

static void cfg_write(int i, uint32_t v) { bar[i] = (v & addr_bits[i]) | flag_bits[i]; }

int main(void) {
    for (int i = 0; i < 2; i++) {
        uint32_t saved = bar[i];
        cfg_write(i, 0xffffffffu);              // 1. write all ones
        uint32_t back = bar[i];                 // 2. read back
        cfg_write(i, saved);                    // 3. restore the address
        uint32_t size = ~(back & ~0xfu) + 1;    // 4. clear flags, invert, add 1
        printf("BAR%d 0x%08x  read-back 0x%08x  size 0x%x (%u KiB)\\n",
               i, saved, back, size, size / 1024);
    }
    return 0;
}
`, note: 'cfg_write plays the hardware: only the implemented address bits store what you write. Step the loop and watch back: 0xfffff000 for the 4 KiB window, 0xffffc008 for the 16 KiB one (its prefetchable flag 0x8 is still there). Step 4 clears the four flag bits before inverting; the debug shows what goes wrong without that.' },
    internals: [
      '**Size.** The kernel\'s PCI core sizes every BAR once during enumeration, with decoding turned off in the command register so the device does not answer at the temporary all-ones address.',
      '**Why it works.** A window of 2^n bytes needs only the address bits from n upwards, because the low n bits select a byte inside the window. The device does not implement those low bits: they always read 0. So after writing all ones, the implemented bits read 1 and the rest 0. As a result every BAR size is a power of two and every BAR address is aligned to its size. A memory BAR is at least 16 bytes, because its low 4 bits are flags.',
      '**Join 64-bit halves.** For a 64-bit BAR the kernel writes all ones to both slots and joins the two read-backs into one 64-bit mask before inverting. Captured on the course VM: BAR4 holds 0x0000000c (binary 1100: memory, 64-bit, prefetchable) and BAR5 holds 0x00003868, giving the address 0x386800000000. `lspci -v` prints it as `Memory at 386800000000 (64-bit, prefetchable) [size=16K]`.',
      '**Use.** Drivers never read BARs: they call `pci_resource_start(pdev, bar)` and `pci_resource_len(pdev, bar)` (macros in include/linux/pci.h, Linux 7.0). sysfs shows the same result: the BAR1 line of /sys/bus/pci/devices/0000:01:00.0/resource on the course VM is `0x00000000fe880000 0x00000000fe880fff 0x0000000000040200`, start and end of a 4 KiB window.',
    ],
    experiments: [
      'Example 1: BAR1 of the course VM\'s network card holds 0xfe880000. The low 4 bits are 0000: bit 0 = 0 memory, bits 2..1 = 00 32-bit, bit 3 = 0 non-prefetchable. lspci: `Memory at fe880000 (32-bit, non-prefetchable) [size=4K]`.',
      'Example 2: a read-back of 0xffffc008. Clear the flags: 0xffffc000. Invert: 0x00003fff. Add one: 0x4000 = 16 384 bytes = 16 KiB, the second line the program prints.',
      'Example 3: a 64-bit BAR in slot 4 holds 0x0000000c and slot 5 holds 0x00003868. The address is (0x3868 << 32) | (0x0000000c & ~0xf) = 0x386800000000. A decoder that treats slot 5 as its own BAR would invent a third window that does not exist.',
      'Change addr_bits[0] to 0xffff0000u and predict the size before you run it.',
      'In the lab, switch to the example BAR and choose 1M, then 64K. How does the read-back change? Which bits are always zero?',
    ],
    debug: {
      brief: 'This sizing code should report 16 KiB for a prefetchable memory BAR, but it prints a size that is not even a power of two. Run it.',
      code: `#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint32_t back = 0xffffc008u;     // read-back after writing all ones
    uint32_t size = ~back + 1;
    printf("size 0x%x (%u bytes)\\n", size, size);
    return 0;
}
`,
      hint: 'The low 4 bits of a memory BAR are not part of the address.',
      rootCause: 'The read-back still contains the flag bits (0x8 = prefetchable). Inverting them as if they were address bits gives ~0xffffc008 + 1 = 0x3ff8 (16 376 bytes) instead of 0x4000. Any BAR with a flag bit set comes out wrong.',
      fix: 'Clear the flags first: uint32_t size = ~(back & ~0xfu) + 1; (for an I/O BAR, clear the low 2 bits: back & ~0x3u).',
    },
    quiz: [
      { q: 'A memory BAR reads back 0xFFFF0000 after writing all ones. How large is its window?', options: ['64 KiB', '16 KiB', '4 GiB', '0xFFFF0000 bytes'], answer: 0, explain: '~0xFFFF0000 + 1 = 0x10000 = 65 536 bytes.' },
      { q: 'A memory BAR reads back 0xFFFFF008. How large is its window?', options: ['4 KiB', '4088 bytes', '8 bytes', '4 GiB'], answer: 0, explain: 'Clear the flag bits: 0xFFFFF000; ~0xFFFFF000 + 1 = 0x1000. Forgetting the mask gives 0xFF8 = 4088, which is wrong.' },
      { q: 'BAR2 (offset 0x18) is a 64-bit memory BAR. Which slots does it use?', options: ['0x18 and 0x1C', 'Only 0x18', '0x18 and 0x14', '0x18 to 0x24'], answer: 0, explain: 'A 64-bit BAR takes its own slot for the low half and the next slot for the high half.' },
      { q: 'A BAR holds 0xfe880000. What do its low 4 bits say?', options: ['Memory, 32-bit, non-prefetchable', 'I/O space', 'Memory, 64-bit, prefetchable', 'The BAR is unused'], answer: 0, explain: 'Bit 0 = 0 memory; bits 2..1 = 00 32-bit; bit 3 = 0 non-prefetchable.' },
    ],
    practical: { task: 'After writing 0xFFFFFFFF to a 32-bit non-prefetchable memory BAR, it reads back 0xFFFFF000. What is the window size in bytes (decimal)?', accept: ['4096', '4 kib', '4kib', '4k', '4 kb', '0x1000'], hint: 'Invert and add one (the flag bits are already 0).', explain: '~0xFFFFF000 = 0x00000FFF; + 1 = 0x1000 = 4096 bytes, like BAR1 of the course VM\'s network card.' },
  }),
];
