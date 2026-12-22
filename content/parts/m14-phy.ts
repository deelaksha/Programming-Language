import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-phy split into 4 parts: Firmware -> PHY -> MAC -> MDIO.
// Kernel facts checked against Linux v6.6 source (drivers/base/firmware_loader/main.c,
// drivers/net/phy/phy_device.c, drivers/net/phy/realtek.c, include/linux/phy.h, include/uapi/linux/mii.h).
// Every program is a user-space MODEL that runs in the simulator; nothing touches hardware.
export const parts: Lesson[] = [
  L({
    id: 'm14-phy.1', title: 'Firmware and request_firmware()',
    summary: 'Many devices run their own code, called firmware. The driver loads it at probe time from a file under /lib/firmware.',
    prerequisites: ['m14-regbits'],
    intro: [
      'Many devices carry a small processor of their own: network cards, Wi-Fi chips, GPUs, switch chips. The code that runs on that processor is **firmware**. Some devices keep it in flash on the board. Many expect the driver to send it to them every time the device starts.',
      'A Linux driver does this in its probe function by calling **request_firmware()**: `request_firmware(&fw, "vendor/file.bin", dev)`. The kernel looks for that file on the root filesystem. If it finds it, it returns a `struct firmware` holding the file\'s bytes (`fw->data`) and length (`fw->size`). The driver copies those bytes into the device through registers or DMA, then calls **release_firmware()** to free the kernel\'s copy. **Every successful request needs one release.**',
      'The file name is relative: the driver asks for `rtl_nic/rtl8168h-2.fw`, not a full path. The kernel tries the directories of its **firmware search path** in order, ending with `/lib/firmware`. If none has the file, request_firmware() returns a negative error code and the kernel log shows a line such as `Direct firmware load for rtl_nic/rtl8168h-2.fw failed with error -2` (-2 is -ENOENT, "no such file").',
      'The lookup reads whatever filesystem is mounted when probe runs. A driver that probes during boot, before the real root filesystem is mounted, sees only the **initramfs**, so its firmware must be copied in there too.',
    ],
    terms: [
      { term: 'Firmware', meaning: 'Code that runs on a processor inside a device, not on the main CPU.' },
      { term: 'request_firmware()', meaning: 'Kernel function a driver calls to get the bytes of a firmware file by name.' },
      { term: 'release_firmware()', meaning: 'Frees the copy that request_firmware() returned. Every successful request needs one.' },
      { term: 'Firmware search path', meaning: 'The directories the kernel tries, in order, when a driver asks for a firmware file.' },
      { term: 'initramfs', meaning: 'A small filesystem in memory that the kernel uses at boot, before the real root filesystem is mounted.' },
    ],
    program: {
      note: 'A MODEL of the search in Linux 6.6 when no custom path is set. files[] stands in for the disk: it holds the one file that exists, compressed with zstd. "6.6.0" stands for the running kernel\'s release string (what uname -r prints). Watch the order: every directory is tried for the plain name first, and only then for name.zst.',
      code: `#include <stdio.h>
#include <string.h>

// MODEL of request_firmware()'s file search (Linux 6.6, no custom path).
const char *on_disk = "/lib/firmware/rtl_nic/rtl8168h-2.fw.zst";
const char *dirs[] = { "/lib/firmware/updates/6.6.0", "/lib/firmware/updates",
                       "/lib/firmware/6.6.0", "/lib/firmware" };
const char *suffix[] = { "", ".zst" };

int main(void) {
    const char *name = "rtl_nic/rtl8168h-2.fw";
    char path[128];
    for (int s = 0; s < 2; s++) {
        for (int d = 0; d < 4; d++) {
            snprintf(path, sizeof path, "%s/%s%s", dirs[d], name, suffix[s]);
            int found = strcmp(path, on_disk) == 0;
            printf("%s %s\\n", found ? "FOUND" : "no   ", path);
            if (found) return 0;
        }
    }
    printf("not found: -ENOENT\\n");
    return 0;
}
`,
    },
    internals: [
      '**Search.** In Linux 6.6 the list is `fw_path[]` in drivers/base/firmware_loader/main.c: a custom path (empty unless set), `/lib/firmware/updates/<release>`, `/lib/firmware/updates`, `/lib/firmware/<release>`, `/lib/firmware`, where <release> is the kernel release string. An empty entry is skipped. The custom path comes from the module parameter `path` of firmware_class, so it can be set on the kernel command line as `firmware_class.path=/some/dir`.',
      '**Decompress.** Distributions ship firmware compressed. If the plain name is missing everywhere, a kernel built with CONFIG_FW_LOADER_COMPRESS_ZSTD tries every directory again with `.zst` appended and decompresses the file; with CONFIG_FW_LOADER_COMPRESS_XZ it then tries `.xz`. On the build machine for this course (Ubuntu 24.04), `/lib/firmware` has 570 entries and the Realtek NIC files in `rtl_nic/` all end in `.fw.zst`.',
      '**Boot timing.** The file is read from the filesystem that is mounted when probe runs. A driver that is built into the kernel, or whose module loads from the initramfs, probes before the real root filesystem is mounted, so its firmware must be copied into the initramfs too.',
      '**Fall back.** If every lookup fails, kernels built with the optional fallback mechanisms can ask user space (through sysfs) or platform firmware for the file before giving up.',
    ],
    experiments: [
      'Example 1: the driver asks for `rtl_nic/rtl8168h-2.fw` and the disk has `/lib/firmware/rtl_nic/rtl8168h-2.fw`. The first three directories fail and the fourth succeeds, so the .zst round is never needed. The program would print three "no" lines and one FOUND.',
      'Example 2: a vendor ships a newer file as `/lib/firmware/updates/rtl_nic/rtl8168h-2.fw` and the old one stays in `/lib/firmware/rtl_nic/`. `/lib/firmware/updates` comes earlier in the list, so the new file wins without deleting the old one.',
      'Example 3: the file was installed as `/lib/firmware/rtl8168h-2.fw`, without the `rtl_nic/` directory. Every lookup builds `<dir>/rtl_nic/rtl8168h-2.fw`, so all of them fail. The log shows "Direct firmware load for rtl_nic/rtl8168h-2.fw failed with error -2", and the driver\'s probe usually fails or runs without firmware.',
      'Change on_disk in the program to "/lib/firmware/updates/rtl_nic/rtl8168h-2.fw" and predict how many lines it prints before FOUND.',
    ],
    debug: {
      brief: 'A NIC driver fails to probe; the kernel log says "Direct firmware load for rtl_nic/rtl8168h-2.fw failed with error -2". The administrator copied the file to the firmware directory. Run the model.',
      code: `#include <stdio.h>
#include <string.h>

// MODEL: where the administrator put the file, and what the driver asks for.
const char *on_disk = "/lib/firmware/rtl8168h-2.fw";

int main(void) {
    const char *name = "rtl_nic/rtl8168h-2.fw";
    char path[128];
    snprintf(path, sizeof path, "/lib/firmware/%s", name);
    printf("kernel tries %s: %s\\n", path, strcmp(path, on_disk) == 0 ? "found" : "-ENOENT");
    return 0;
}
`,
      hint: 'Compare the path the kernel builds with the path of the file on disk, character by character.',
      rootCause: 'The name a driver passes to request_firmware() is a path relative to each search directory, and it includes the subdirectory rtl_nic/. The file was copied to /lib/firmware/rtl8168h-2.fw, so /lib/firmware/rtl_nic/rtl8168h-2.fw does not exist and every lookup returns -ENOENT (error -2).',
      fix: 'Install the file as /lib/firmware/rtl_nic/rtl8168h-2.fw (or rtl8168h-2.fw.zst on a kernel with zstd support). If the driver loads from the initramfs, rebuild the initramfs too.',
    },
    quiz: [
      { q: 'A driver calls request_firmware(&fw, "acme/nic.bin", dev) on Linux 6.6 with no custom path. Which full path is tried first?', options: ['/lib/firmware/updates/<release>/acme/nic.bin', '/lib/firmware/acme/nic.bin', '/lib/firmware/acme/nic.bin.zst', '/usr/lib/acme/nic.bin'], answer: 0, explain: 'The empty custom path is skipped, so the first entry of fw_path[] is /lib/firmware/updates/<release>. /lib/firmware itself is last, and .zst names are tried only after the plain name failed everywhere.' },
      { q: 'What must a driver call after it has copied the firmware into the device?', options: ['release_firmware(fw)', 'free(fw)', 'request_firmware() again with a NULL name', 'Nothing: the kernel frees it when probe returns'], answer: 0, explain: 'request_firmware() allocates a struct firmware with the file\'s data. release_firmware() frees it; forgetting it leaks kernel memory.' },
      { q: 'The log says "Direct firmware load for acme/nic.bin failed with error -2". What does -2 mean?', options: ['-ENOENT: no such file in any search directory', 'The file is too large', 'The firmware crashed on the device', 'The device rejected the firmware version'], answer: 0, explain: 'Error -2 is -ENOENT. The kernel did not find the file under any directory of the search path.' },
      { q: 'A driver built into the kernel requests its firmware during boot, before the root filesystem is mounted. Where must the file be?', options: ['In the initramfs', 'Only in /lib/firmware on the root filesystem', 'In /proc', 'In the device\'s PCI BAR'], answer: 0, explain: 'request_firmware() reads files from the filesystem mounted at that moment. Before the root filesystem is mounted, that is the initramfs.' },
    ],
    practical: { task: 'Which directory is the last entry of the firmware search path in Linux 6.6, where most distributions install firmware files?', accept: ['/lib/firmware', '/lib/firmware/', 'lib/firmware'], hint: 'The updates directories come before it.', explain: '/lib/firmware. The kernel tries /lib/firmware/updates/<release>, /lib/firmware/updates and /lib/firmware/<release> before it.' },
  }),

  L({
    id: 'm14-phy.2', title: 'The PHY and its registers',
    summary: 'The PHY drives the cable and negotiates the link. Software controls it through a small set of standard 16-bit registers.',
    prerequisites: ['m14-phy.1'],
    intro: [
      'An Ethernet port needs a chip, or a block inside a chip, that turns bits into electrical or optical signals on the cable and back. That is the **PHY** (physical-layer device), the port\'s translator to the wire. It encodes bits for the wire and detects whether a cable with a working partner is attached: the **link**. It also agrees with the other end on speed and duplex, and that agreement is **auto-negotiation**.',
      'Software controls a PHY through 32 **registers** of 16 bits each, numbered 0 to 31. The first few mean the same on every PHY (IEEE 802.3 clause 22). Registers 0 and 1 are **BMCR / BMSR**: basic mode control and basic mode status. Registers 2 and 3 hold the **PHY identifier**. The rest are vendor-specific.',
      'Useful BMCR bits: bit 15 resets the PHY, bit 12 enables auto-negotiation, bit 9 restarts it, bits 13 and 6 select the speed when auto-negotiation is off, bit 8 selects full duplex. Useful BMSR bits: bit 2 is link status, bit 5 is "auto-negotiation complete", bits 11–15 say which 10 and 100 Mb/s modes the PHY can do.',
    ],
    terms: [
      { term: 'PHY', meaning: 'Physical-layer device: line coding, link detection and auto-negotiation for one port.' },
      { term: 'Link', meaning: 'A working connection to a partner PHY at an agreed speed and duplex.' },
      { term: 'Auto-negotiation', meaning: 'The exchange in which two PHYs agree on speed, duplex and pause settings.' },
      { term: 'Duplex', meaning: 'Full duplex sends and receives at the same time; half duplex takes turns.' },
      { term: 'BMCR / BMSR', meaning: 'PHY registers 0 and 1: basic mode control and basic mode status.' },
      { term: 'PHY identifier', meaning: 'Registers 2 and 3 together: a 32-bit value naming the vendor, model and revision.' },
    ],
    program: {
      note: 'A MODEL of a PHY\'s first four registers, with values a Realtek RTL8211F gigabit PHY could return (examples, not read from hardware). Watch how one 16-bit register holds many independent bits, and how registers 2 and 3 are joined into one 32-bit identifier.',
      code: `#include <stdio.h>
#include <stdint.h>

// MODEL: registers 0-3 of a gigabit PHY (example values).
uint16_t reg[32] = { 0x1140, 0x796d, 0x001c, 0xc916 };

int main(void) {
    uint16_t bmcr = reg[0], bmsr = reg[1];
    printf("BMCR 0x%04x: autoneg enabled %d, full duplex %d\\n",
           bmcr, (bmcr >> 12) & 1, (bmcr >> 8) & 1);
    printf("BMSR 0x%04x: link up %d, autoneg complete %d\\n",
           bmsr, (bmsr >> 2) & 1, (bmsr >> 5) & 1);
    printf("  can do 100 full %d, 10 full %d\\n", (bmsr >> 14) & 1, (bmsr >> 12) & 1);
    uint32_t id = (uint32_t)reg[2] << 16 | reg[3];
    printf("PHY id 0x%08x: model %u, revision %u\\n", id, (id >> 4) & 0x3f, id & 0xf);
    return 0;
}
`,
    },
    internals: [
      '**Identify.** Registers 2 and 3 split the ID. Register 2 holds bits 3–18 of the vendor\'s OUI (the organisation number from IEEE). In register 3, bits 15–10 hold OUI bits 19–24, bits 9–4 the vendor\'s model number and bits 3–0 the revision. Linux builds the 32-bit value exactly like the program: `phy_id = PHYSID1 << 16 | PHYSID2` (get_phy_c22_id() in drivers/net/phy/phy_device.c).',
      '**Match.** Linux binds a **PHY driver** by that identifier. In Linux 6.6 a `struct phy_driver` has `.phy_id` and `.phy_id_mask`, and the match succeeds when the two IDs agree in every bit set in the mask. drivers/net/phy/realtek.c lists the RTL8211F as `PHY_ID_MATCH_EXACT(0x001cc916)` (all 32 bits must match); `PHY_ID_MATCH_MODEL(id)` uses the mask GENMASK(31, 4), which ignores the 4 revision bits.',
      '**Fall back.** If no driver matches, phylib uses its built-in "Generic PHY" driver, which only knows the standard registers.',
      '**Access.** The register names in kernel code come from include/uapi/linux/mii.h: MII_BMCR 0x00, MII_BMSR 0x01, MII_PHYSID1 0x02, MII_PHYSID2 0x03, and bit masks such as BMCR_ANENABLE 0x1000, BMCR_ANRESTART 0x0200, BMCR_RESET 0x8000, BMSR_LSTATUS 0x0004 and BMSR_ANEGCOMPLETE 0x0020. A driver reads them with `phy_read(phydev, MII_BMSR)`.',
    ],
    experiments: [
      'Example 1: BMCR = 0x1140 sets bits 12, 8 and 6: auto-negotiation enabled, full duplex, and speed bits 13:6 = 0:1, which means 1000 Mb/s when auto-negotiation is off. This is a common reset value of a gigabit PHY.',
      'Example 2: BMSR = 0x7949 differs from 0x796d in bits 2 and 5 (0x6d = 0110 1101, 0x49 = 0100 1001). The program would print "link up 0, autoneg complete 0": no cable, or the partner has not finished negotiating.',
      'Example 3: registers 2 and 3 read 0x001c and 0xc917. The id is 0x001cc917: same vendor and model 17, revision 7. A driver with PHY_ID_MATCH_EXACT(0x001cc916) does not match it; one with PHY_ID_MATCH_MODEL(0x001cc916) does, because the mask ignores bits 3–0.',
      'Set reg[0] to 0x8000 | 0x1140 in the program. Which printed line changes? (None: the program does not print bit 15, the reset bit. Add a line that does.)',
    ],
    debug: {
      brief: 'A board was built with a newer revision of the same PHY. Linux now reports the "Generic PHY" driver and the vendor\'s special features stop working. Run the model of the ID match.',
      code: `#include <stdio.h>
#include <stdint.h>

// MODEL of phylib's match: the IDs must agree in every bit of the mask.
int main(void) {
    uint32_t phy_id = 0x001cc917;               // read from registers 2 and 3
    uint32_t drv_id = 0x001cc916, drv_mask = 0xffffffff;
    int match = ((phy_id ^ drv_id) & drv_mask) == 0;
    printf("driver for 0x%08x matches PHY 0x%08x: %s\\n", drv_id, phy_id, match ? "yes" : "no");
    return 0;
}
`,
      hint: 'Which bits of the identifier are the revision, and does this mask ignore them?',
      rootCause: 'The driver entry matches all 32 bits (an exact match, mask 0xffffffff). The new chip has revision 7 instead of 6, so bit 0 differs, no driver matches, and phylib falls back to the Generic PHY driver.',
      fix: 'Match on the model, not the revision: mask 0xfffffff0 (PHY_ID_MATCH_MODEL in the kernel), or add an entry for the new revision if it really needs different handling.',
    },
    quiz: [
      { q: 'Which block negotiates 1000 Mb/s full duplex with the link partner?', options: ['The PHY', 'The CPU\'s network stack', 'The firmware loader', 'The kernel\'s PHY ID table'], answer: 0, explain: 'Auto-negotiation is a PHY function; it happens between the two PHYs at the ends of the cable.' },
      { q: 'BMSR = 0x796d. Is bit 2 (link status) set?', code: `uint16_t bmsr = 0x796d;\nprintf("%d\\n", (bmsr >> 2) & 1);`, options: ['Yes, it prints 1', 'No, it prints 0', 'It prints 0x6d', 'It prints 2'], answer: 0, explain: '0x6d = 0110 1101; bit 2 is 1.' },
      { q: 'Registers 2 and 3 read 0x0022 and 0x1622. What 32-bit id does phylib build?', options: ['0x00221622', '0x16220022', '0x00001644', '0x2216'], answer: 0, explain: 'Register 2 goes in the upper 16 bits, register 3 in the lower: 0x0022 << 16 | 0x1622.' },
      { q: 'Which bits of the 32-bit PHY id does PHY_ID_MATCH_MODEL ignore?', options: ['Bits 3–0, the revision', 'Bits 31–16, register 2', 'Bits 9–4, the model', 'None'], answer: 0, explain: 'Its mask is GENMASK(31, 4): every bit except the 4 revision bits.' },
    ],
    practical: { task: 'Which standard PHY register number (decimal) holds the basic mode status (BMSR), including the link bit?', accept: ['1', 'register 1', 'reg 1', '0x1', '0x01'], hint: 'BMCR is register 0.', explain: 'Register 1, BMSR. Bit 2 is link status, bit 5 is auto-negotiation complete.' },
  }),

  L({
    id: 'm14-phy.3', title: 'The MAC and the MAC–PHY interface',
    summary: 'The MAC builds and checks Ethernet frames and moves them to memory. MII, RGMII and SGMII are standard ways for it to pass bits to the PHY.',
    prerequisites: ['m14-phy.2'],
    intro: [
      'The PHY deals with signals; the **MAC** (media access controller) deals with frames. On transmit it takes a frame from the descriptor ring, adds the preamble and start-of-frame delimiter in front and the **FCS** (a CRC-32 checksum) at the end, and hands the bits to the PHY. On receive it checks the FCS, drops frames with a bad checksum, filters on destination MAC address, and writes good frames into receive buffers.',
      'The MAC and the PHY are often separate chips, or separate blocks inside one chip, so the way they talk is standardised. **MII / GMII** are the parallel options. MII (media-independent interface) uses 4 data lines in each direction clocked at 25 MHz for 100 Mb/s; GMII widens that to 8 lines at 125 MHz for 1000 Mb/s. **RGMII** (reduced GMII) keeps 4 lines but sends data on both edges of a 125 MHz clock, saving pins. **SGMII** (serial GMII) uses one differential pair per direction at 1.25 Gbaud, with **8b/10b** coding.',
      'Which interface a board uses is fixed by its wiring, so the driver has to be told. On a system-on-chip the device tree says it, for example `phy-mode = "rgmii-id";`. Linux keeps it as a `phy_interface_t` value such as PHY_INTERFACE_MODE_RGMII or PHY_INTERFACE_MODE_SGMII.',
    ],
    terms: [
      { term: 'MAC', meaning: 'Media access controller: builds and checks frames (preamble, FCS), filters addresses, moves frames to and from memory.' },
      { term: 'FCS', meaning: 'Frame check sequence: the CRC-32 at the end of every Ethernet frame.' },
      { term: 'MII / GMII', meaning: 'Parallel MAC–PHY interfaces: 4 bits at 25 MHz (100 Mb/s) and 8 bits at 125 MHz (1000 Mb/s).' },
      { term: 'RGMII', meaning: 'Reduced GMII: 4 data bits on both clock edges at 125 MHz for 1000 Mb/s, 12 signals in all.' },
      { term: 'SGMII', meaning: 'Serial GMII: one differential pair per direction at 1.25 Gbaud with 8b/10b coding.' },
      { term: '8b/10b', meaning: 'A line code that sends every 8 data bits as 10 bits on the wire, so 20% of the bit rate is overhead.' },
    ],
    program: {
      note: 'Arithmetic only, no hardware: the data rate of each interface is data lines x clock x bits per clock edge. Watch why RGMII reaches 1000 Mb/s with half the lines of GMII, and why SGMII needs 1250 Mbaud to carry 1000 Mb/s.',
      code: `#include <stdio.h>

// Data rate of a parallel MAC-PHY interface = lines x clock (MHz) x edges used.
struct iface { const char *name; int lines; int mhz; int edges; };

int main(void) {
    struct iface m[3] = {
        { "MII  ", 4, 25, 1 },
        { "GMII ", 8, 125, 1 },
        { "RGMII", 4, 125, 2 },
    };
    for (int i = 0; i < 3; i++) {
        printf("%s %d lines x %3d MHz x %d edge(s) = %4d Mb/s\\n", m[i].name,
               m[i].lines, m[i].mhz, m[i].edges, m[i].lines * m[i].mhz * m[i].edges);
    }
    // SGMII: one serial pair, 1250 Mbaud, 8b/10b sends 10 bits per data byte
    printf("SGMII 1 pair x 1250 Mbaud x 8/10        = %4d Mb/s\\n", 1250 * 8 / 10);
    return 0;
}
`,
    },
    internals: [
      '**Frame.** On the wire every Ethernet frame starts with 7 bytes of preamble (0x55) and a start-of-frame delimiter (0xD5), defined in IEEE 802.3 clause 3. The MAC generates them on transmit and strips them on receive, and it computes and checks the 4-byte FCS. Software normally never sees the preamble or SFD, and sees the FCS only if it asks for it.',
      '**Clock.** RGMII samples data on both clock edges, so the data must be stable around each edge. The board or one of the chips adds about 2 ns of delay to the clock. The Linux phy-mode names say who adds it: "rgmii" (neither chip adds the delay, the board traces must), "rgmii-id" (the PHY adds it in both directions), "rgmii-rxid" and "rgmii-txid" (only one direction). A wrong choice gives a link that comes up but loses or corrupts most frames.',
      '**Serialise.** SGMII also carries 10 and 100 Mb/s by repeating each byte 100 or 10 times, and it passes the PHY\'s link state to the MAC in its own auto-negotiation words.',
      '**Placement.** Where the blocks live varies: a PCIe NIC usually contains MAC and PHY; a system-on-chip has the MAC on-chip and an external PHY; a switch chip has many MACs.',
    ],
    experiments: [
      'Example 1: MII at 10 Mb/s keeps the 4 lines but slows the clock to 2.5 MHz: 4 x 2.5 = 10 Mb/s. The same pins serve both speeds.',
      'Example 2: RGMII at 1000 Mb/s: 4 lines x 125 MHz = 500 Mb/s per edge type, and using both rising and falling edges doubles it to 1000 Mb/s. That is how 12 signals (clock, control and 4 data per direction) replace GMII\'s 24 or so.',
      'Example 3: an SGMII lane runs at 1.25 Gbaud. 8b/10b turns each data byte into 10 line bits, so 1250 x 8 / 10 = 1000 Mb/s of frame data.',
      'Add a fourth row to the program for MII at 10 Mb/s. The rate needs 2.5 MHz, which an int cannot hold: what would you change?',
    ],
    debug: {
      brief: 'A bring-up script estimates the RGMII data rate and reports 500 Mb/s, so the engineer configures the MAC for 100 Mb/s "to be safe". Run it.',
      code: `#include <stdio.h>

int main(void) {
    int lines = 4, mhz = 125;
    int rate = lines * mhz;          // RGMII data rate in Mb/s?
    printf("RGMII rate: %d Mb/s\\n", rate);
    return 0;
}
`,
      hint: 'On which clock edges does RGMII transfer data?',
      rootCause: 'RGMII is double data rate: it transfers 4 bits on the rising edge and 4 on the falling edge of the 125 MHz clock. The formula counts only one edge per cycle and gets 500 Mb/s instead of 1000 Mb/s.',
      fix: 'int rate = lines * mhz * 2; /* both edges */ which prints 1000.',
    },
    quiz: [
      { q: 'Which block computes and checks the FCS of an Ethernet frame?', options: ['The MAC', 'The PHY', 'The firmware loader', 'The MDIO bus'], answer: 0, explain: 'Framing work (preamble, SFD, FCS, address filtering) is the MAC\'s job; the PHY handles the signals.' },
      { q: 'How does RGMII carry 1000 Mb/s over 4 data lines with a 125 MHz clock?', options: ['It transfers data on both clock edges', 'It compresses the frames', 'It uses 8b/10b coding', 'It cannot; RGMII is limited to 100 Mb/s'], answer: 0, explain: '4 lines x 125 MHz x 2 edges = 1000 Mb/s.' },
      { q: 'What does this print?', code: `printf("%d\\n", 1250 * 8 / 10);`, options: ['1000', '1250', '800', '100'], answer: 0, explain: '1250 x 8 = 10000, divided by 10 is 1000: the data rate of an SGMII lane at 1.25 Gbaud with 8b/10b coding.' },
      { q: 'A device tree says phy-mode = "rgmii-id". What does "id" ask for?', options: ['The PHY adds the clock delay in both directions', 'The PHY has an identifier', 'The MAC ignores the PHY', 'The link runs at half duplex'], answer: 0, explain: '"id" means internal delay on both RX and TX, added by the PHY.' },
    ],
    practical: { task: 'Which MAC–PHY interface uses one serial differential pair per direction at 1.25 Gbaud? (Type its name.)', accept: ['sgmii'], hint: 'Serial GMII.', explain: 'SGMII. RGMII and GMII are parallel; SGMII serialises the same data with 8b/10b coding.' },
  }),

  L({
    id: 'm14-phy.4', title: 'MDIO: reading and writing PHY registers',
    summary: 'The MAC reads and writes PHY registers over MDIO, a two-wire bus. A clause-22 frame carries an opcode, a PHY address, a register number and 16 data bits.',
    prerequisites: ['m14-phy.3'],
    intro: [
      'The data interface carries frames. PHY registers are reached over a second, slow side channel, **MDIO / MDC** (management data input/output, IEEE 802.3 **clause 22**). It has two wires: MDC, a clock driven by the MAC, and MDIO, a data line both sides can drive. Several PHYs can share one bus; each has a 5-bit **PHY address**.',
      'Every access is one **frame**: 32 bits of **preamble** (all 1s), start **ST = 01**, opcode **OP = 10** for a read or **01** for a write, the 5-bit PHY address, the 5-bit register number, a 2-bit **turnaround (TA)**, and 16 data bits, most significant bit first. For a write the MAC sends everything, with TA = 10. For a read the MAC stops driving the line at TA, the PHY drives a 0 in the second TA bit, and then the PHY sends the 16 data bits.',
      'One trap: BMSR bit 2, link status, is a **latching-low bit**. If the link drops even briefly, the bit reads 0 until BMSR has been read, even if the link came back long ago. **The first read reports "there was a drop"; a second read gives the link state now.**',
    ],
    terms: [
      { term: 'MDIO / MDC', meaning: 'The management bus: MDIO is the data line, MDC the clock driven by the MAC.' },
      { term: 'Clause 22', meaning: 'The IEEE 802.3 section that defines this frame format and the 32 basic PHY registers.' },
      { term: 'PHY address', meaning: '5-bit number (0–31) that selects one PHY on a shared MDIO bus.' },
      { term: 'Turnaround (TA)', meaning: 'Two bit times between the address and the data, during which a read hands the line from MAC to PHY.' },
      { term: 'Latching-low bit', meaning: 'A status bit that stays 0 after a failure until it is read, so short drops are not missed.' },
    ],
    program: {
      note: 'A MODEL: it builds the 32 bits that follow the preamble and decodes them again. The bits are printed in groups: ST, OP, PHY address, register, TA, data. In the read frame the data bits are what the PHY sends back (0x796d is an example BMSR value), and the first TA bit is really "nobody drives", shown as 1 because the line has a pull-up.',
      code: `#include <stdio.h>
#include <stdint.h>

// Clause-22 frame after the 32 preamble 1s: ST(2)=01 OP(2) PHYAD(5) REGAD(5) TA(2)=10 DATA(16)
uint32_t frame(uint32_t op, uint32_t phy, uint32_t reg, uint32_t data) {
    return (1u << 30) | (op << 28) | (phy << 23) | (reg << 18) | (2u << 16) | (data & 0xffff);
}

void show(uint32_t f) {
    for (int i = 31; i >= 0; i--) {
        putchar(((f >> i) & 1) ? '1' : '0');
        if (i == 30 || i == 28 || i == 23 || i == 18 || i == 16) putchar(' ');
    }
    printf("  op %u phy %u reg %u data 0x%04x\\n",
           (f >> 28) & 3, (f >> 23) & 31, (f >> 18) & 31, f & 0xffff);
}

int main(void) {
    show(frame(1, 1, 0, 0x1200));   // write BMCR: enable + restart auto-negotiation
    show(frame(2, 1, 1, 0x796d));   // read BMSR: the PHY answers 0x796d
    return 0;
}
`,
    },
    internals: [
      '**Register.** MAC drivers register the bus with `mdiobus_register()`. phylib then scans the 32 addresses, reads registers 2 and 3 of each, and binds PHY drivers by ID.',
      '**Shift out.** `phy_read(phydev, MII_BMSR)` and `phy_write(phydev, MII_BMCR, val)` end in the bus driver\'s read and write functions, which shift out these frames (often in hardware). With the preamble a frame is 64 bit times, and clause 22 limits MDC to 2.5 MHz (a period of at least 400 ns), so one register access takes about 25.6 µs. That is slow compared with a memory-mapped register, so drivers poll PHYs about once a second or use the PHY\'s interrupt pin. Some PHYs accept frames without the preamble.',
      '**Read the link.** Linux 6.6, drivers/net/phy/phy_device.c, genphy_update_link(): it reads BMSR, and if the link bit is 1 it stops there. If the bit is 0, it reads BMSR again and uses the second value, so a latched drop does not hide a link that is up now. In polling mode with the link already up it does only one read, on purpose, so that a short drop is noticed. The kernel comment: "The link state is latched low so that momentary link drops can be detected."',
      '**Clause 45.** Clause 45 frames start with ST = 00 and reach many more registers, for 10 Gb/s and faster PHYs.',
    ],
    experiments: [
      'Example 1: read register 2 (PHYID1) of the PHY at address 3. ST 01, OP 10, PHYAD 00011, REGAD 00010, TA 10: the first 16 bits are `01 10 00011 00010 10`, and the PHY fills in the 16 data bits, 0x001c on an RTL8211F.',
      'Example 2: write BMCR = 0x8000 (software reset) to PHY 1. Only the data field changes compared with the first frame of the program: `1000000000000000` instead of `0001001000000000`.',
      'Example 3: the link dropped for a moment and came back. First BMSR read: bit 2 = 0 (the latched drop, which the read clears). Second read: bit 2 = 1. A driver that reads once reports "down"; reading again gives the current "up".',
      'Change the program to read BMSR from PHY address 31. Which group of bits changes, and what does it become?',
    ],
    debug: {
      brief: 'A driver reports the link as down, although the cable is plugged in and traffic flows. The link dropped briefly a minute ago. Run the model.',
      code: `#include <stdio.h>

// MODEL: BMSR bit 2 (link status) latches low. The link dropped briefly
// earlier and is up again now.
int latched_down = 1;
int link_now = 1;

int read_bmsr(void) {
    int link = latched_down ? 0 : link_now;
    latched_down = 0;              // reading clears the latch
    return 0x7949 | (link << 2);   // example value, link bit inserted
}

int main(void) {
    int bmsr = read_bmsr();
    printf("BMSR 0x%04x: link %s\\n", bmsr, (bmsr & 4) ? "up" : "down");
    return 0;
}
`,
      hint: 'What does "latching low" mean for the first read after a drop?',
      rootCause: 'BMSR\'s link-status bit latches low after an outage and reads 0 until it has been read once. The driver reads BMSR a single time, gets the latched 0, and reports "down" although the link is up now.',
      fix: 'If the first read shows the link down, read BMSR again and use the second value for the current state (the first one tells you a drop happened). Kernel drivers get this from phylib\'s genphy_update_link().',
    },
    quiz: [
      { q: 'In a clause-22 MDIO frame, what is the opcode for a read?', options: ['10', '01', '00', '11'], answer: 0, explain: 'OP = 10 is read, 01 is write. ST = 01 marks the start of a clause-22 frame.' },
      { q: 'How many bits select the register in a clause-22 frame?', options: ['5', '3', '8', '16'], answer: 0, explain: '5 bits: registers 0–31. Another 5 bits select one of up to 32 PHYs on the bus.' },
      { q: 'What does this print?', code: `uint32_t f = (1u << 30) | (2u << 28) | (3u << 23) | (2u << 18) | (2u << 16);\nprintf("%u %u\\n", (f >> 23) & 31, (f >> 18) & 31);`, options: ['3 2', '2 3', '1 2', '3 0'], answer: 0, explain: 'Bits 27–23 hold the PHY address (3) and bits 22–18 the register (2), as in the program\'s decoder.' },
      { q: 'A driver reads BMSR once right after a brief link drop and the link is up again. What does bit 2 show?', options: ['0, because the bit latched low', '1, the current state', 'It depends on the speed', 'The read fails'], answer: 0, explain: 'The link bit keeps the 0 until it has been read. The second read shows 1.' },
    ],
    practical: { task: 'Write the 2-bit opcode of a clause-22 MDIO write.', accept: ['01', '0b01', 'op=01', 'op 01'], hint: 'A read is 10.', explain: '01 is write and 10 is read. Together with ST = 01, a write frame begins 0101.' },
  }),
];
