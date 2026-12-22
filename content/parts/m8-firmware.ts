import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'beginner', ...l, module: 8, status: 'ready' });

// m8-firmware split into 4 one-idea lessons: firmware (reset vector, POST, memory map), the legacy BIOS
// and the MBR, UEFI and GPT, and the boot loader (GRUB's stages). Every program is a small C model that
// builds its own bytes in an array, so it prints the same everywhere and runs in the simulator.
// Facts checked on the course machine (gcc 13.3, x86-64 Ubuntu): /usr/lib/grub/i386-pc/boot.img is 512 bytes
// and holds 01 00 00 00 00 00 00 00 at offset 0x5C (the sector where core.img starts).
export const parts: Lesson[] = [
  L({
    id: 'm8-firmware.1', title: 'Firmware',
    summary: "Firmware is the program in the motherboard's flash chip that runs first. It starts at the CPU's reset vector, makes RAM usable and builds a memory map for the operating system.",
    prerequisites: ['m1-endian', 'm1-octal-hex'],
    intro: [
      "When you switch a computer on, RAM is empty. There is no operating system anywhere in memory, yet something has to run first. That is the **firmware**: a program stored in a chip of **flash memory** on the motherboard, which keeps its contents without power. PCs have used two kinds, the legacy BIOS and its successor UEFI; the next two parts look at each. This part covers what both do first.",
      "Every x86 CPU starts the same way. It leaves reset in 16-bit **real mode** and fetches its first instruction from **physical address** `0xFFFFFFF0`, 16 bytes below 4 GiB. That address is the **reset vector**. The chipset maps the firmware flash chip at the top of the 4 GiB range, so **the very first instruction comes from the firmware, not from RAM**.",
      "The firmware then runs the **POST** (Power-On Self-Test). It configures the memory controller so RAM becomes usable and finds the devices. It also builds a **memory map**: a list of physical address ranges, each marked as usable RAM or reserved for devices and the firmware itself. The operating system reads this map later to learn which memory it may use. Finally the firmware picks a boot device.",
    ],
    terms: [
      { term: 'Firmware', meaning: 'Software stored in a flash chip on the board. It runs before any operating system.' },
      { term: 'Flash memory', meaning: 'Memory that keeps its contents without power, like a USB stick.' },
      { term: 'Physical address', meaning: 'A number that selects one byte on the memory bus: RAM, a device, or the flash chip.' },
      { term: 'Reset vector', meaning: 'The fixed address a CPU fetches its first instruction from after reset: 0xFFFFFFF0 on x86.' },
      { term: 'Real mode', meaning: 'The 16-bit mode of the original 8086, which can address 1 MiB. Every x86 CPU still starts in it.' },
      { term: 'POST', meaning: 'Power-On Self-Test: the firmware initialises and checks RAM and devices.' },
      { term: 'Memory map', meaning: 'The firmware\'s list of physical address ranges and what each one is: usable RAM or reserved.' },
    ],
    lab: { id: 'm8-boot', props: { part: 'firmware', firmware: 'bios' }, caption: 'Step from power-on to the moment the kernel is loaded along the legacy BIOS path the course machine really took. For this part, watch the first stages: reset vector, POST and the memory map.' },
    program: { note: 'Runs in the simulator. A model of a firmware memory map with example values (a real one has more entries). Step through the loop: a region\'s size is end - start + 1 bytes, because end is the last byte that belongs to it. Only type-1 regions count as usable RAM. The last region is the flash chip itself, and the reset vector lies inside it.', code: "#include <stdio.h>\n#include <stdint.h>\n\n// A model of the memory map firmware builds during POST (example values).\n// type 1 = usable RAM, type 2 = reserved: firmware, devices, do not touch. end is inclusive.\nstruct region { uint32_t start; uint32_t end; int type; };\n\nstruct region map[4] = {\n    { 0x00000000, 0x0009fbff, 1 },   // low RAM, below 640 KiB\n    { 0x0009fc00, 0x000fffff, 2 },   // video memory and the old BIOS area\n    { 0x00100000, 0x7ffdafff, 1 },   // RAM from 1 MiB up\n    { 0xfffc0000, 0xffffffff, 2 },   // the firmware flash, mapped just below 4 GiB\n};\n\nint main(void) {\n    unsigned usable_kib = 0;\n    for (int i = 0; i < 4; i++) {\n        unsigned kib = (unsigned)((map[i].end - map[i].start + 1) / 1024);\n        printf(\"%08x-%08x %s %u KiB\\n\", (unsigned)map[i].start, (unsigned)map[i].end,\n               map[i].type == 1 ? \"usable  \" : \"reserved\", kib);\n        if (map[i].type == 1) usable_kib += kib;\n    }\n    printf(\"usable RAM: %u KiB\\n\", usable_kib);\n    printf(\"reset vector 0xfffffff0 is in the flash region: %s\\n\",\n           0xfffffff0u >= map[3].start ? \"yes\" : \"no\");\n    return 0;\n}\n" },
    internals: [
      "**Reset.** The first fetch is a special case of real mode. Real mode normally reaches only the first 1 MiB, but at reset the hidden base of the CS register is 0xFFFF0000 and IP is 0xFFF0, so the first address is 0xFFFF0000 + 0xFFF0 = 0xFFFFFFF0. The instruction there is usually a jump into the rest of the firmware. Until the memory controller is set up there is no usable RAM, so the earliest firmware code works with registers and, on many CPUs, uses the cache as temporary memory.",
      "**Report the map.** A BIOS reports the memory map through the software interrupt `INT 15h` with `AX=E820h`, which is why it is called the **E820 map**; UEFI firmware returns it from its GetMemoryMap() service. Linux prints the map at boot. A real line from the course machine (a QEMU/KVM guest whose firmware is SeaBIOS 1.16.3): `BIOS-e820: [mem 0x0000000000100000-0x000000007ffdafff] System RAM`, the same range as region 3 in the program.",
      "**The legacy hole (optional).** The reserved range from 640 KiB to 1 MiB (0xA0000–0xFFFFF) is a leftover of the IBM PC of 1981, which gave those addresses to video memory and ROM chips. Every PC since keeps the hole, so the map has usable RAM below it and above it.",
    ],
    experiments: [
      'Example 1: region 1 runs from 0x00000000 to 0x0009fbff, end included. Its size is 0x9fbff - 0x0 + 1 = 0x9fc00 = 654336 bytes, and 654336 / 1024 = 639 KiB. Without the + 1 the program would be one byte short.',
      'Example 2: the reset vector 0xfffffff0 is 0x100000000 - 0x10, 16 bytes below 4 GiB. Region 4, 0xfffc0000–0xffffffff, is 256 KiB of flash, and 0xfffffff0 >= 0xfffc0000, so the program prints yes.',
      'Example 3: the program adds only type-1 regions: 639 + 2095980 = 2096619 KiB. That is 533 KiB less than 2 GiB (2097152 KiB). 385 KiB are the reserved hole of region 2. The last 148 KiB below 2 GiB (0x7ffdb000–0x7fffffff) are not in the map as usable RAM, because the firmware keeps them for itself.',
      'In the lab, step through the BIOS path up to the moment a boot device is chosen. Which stages happen before any disk is read?',
      'Change region 2 to type 1 and run. The total goes up by 385 KiB, but an operating system that trusted this map would put its data in video memory and ROM.',
    ],
    debug: {
      brief: 'This program should report 639 KiB of low RAM for the region 0x00000000–0x0009fbff, but it prints 638 KiB.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\n// end is the LAST byte of each region (inclusive), as in the firmware memory map\nstruct region { uint32_t start; uint32_t end; };\nstruct region low = { 0x00000000, 0x0009fbff };   // low RAM: 639 KiB\n\nint main(void) {\n    unsigned bytes = (unsigned)(low.end - low.start);\n    printf(\"low RAM: %u bytes = %u KiB\\n\", bytes, bytes / 1024);\n    return 0;\n}\n",
      hint: 'Is end the first byte after the region, or the last byte inside it? Count the bytes in a region that runs from 0 to 3.',
      rootCause: 'end is inclusive: it is the last byte of the region. A region from 0 to 3 has 4 bytes, not 3 - 0 = 3. Here end - start is 654335, one byte short of 654336, and integer division by 1024 then rounds 638.99… down to 638.',
      fix: 'unsigned bytes = (unsigned)(low.end - low.start + 1);',
    },
    quiz: [
      { q: 'Where does an x86 CPU fetch its very first instruction after reset?', options: ['From address 0x7C00 in RAM', 'From physical address 0xFFFFFFF0, mapped to the firmware flash', 'From sector 0 of the boot disk', 'From address 0 in RAM'], answer: 1, explain: 'The reset vector is 0xFFFFFFF0. RAM is not even usable yet; the chipset maps the firmware chip at the top of the 4 GiB range.' },
      { q: 'In which mode is an x86-64 CPU when it leaves reset?', options: ['16-bit real mode', '64-bit long mode', '32-bit protected mode', 'Whatever mode it was in before power-off'], answer: 0, explain: 'Every x86 CPU, including 64-bit ones, starts in the 16-bit real mode of the 8086. The firmware or the operating system switches modes later.' },
      { q: 'What does the firmware build during POST that the operating system later reads to know which memory it may use?', options: ['The memory map', 'The partition table', 'The kernel command line', 'The page tables of the first process'], answer: 0, explain: 'The memory map (E820 on a BIOS) lists which physical address ranges are usable RAM and which are reserved.' },
      { q: 'A region in the program is { 0x00100000, 0x001fffff, 1 }. How many KiB does the program print for it?', code: 'unsigned kib = (unsigned)((map[i].end - map[i].start + 1) / 1024);', options: ['1024', '1023', '2048', '1048576'], answer: 0, explain: '0x1fffff - 0x100000 + 1 = 0x100000 = 1048576 bytes = 1024 KiB.' },
    ],
    practical: { task: 'In the program, change the end of region 3 from 0x7ffdafff to 0x3fffffff and run. What number does the "usable RAM" line print?', accept: ['1048191', '1048191 kib', 'usable ram: 1048191 kib'], hint: 'Region 3 is now 0x3fffffff - 0x100000 + 1 bytes. Add region 1\'s 639 KiB.', explain: 'Region 3 is 1073741824 - 1048576 = 1072693248 bytes = 1047552 KiB; plus 639 KiB gives 1048191 KiB.' },
  }),

  L({
    id: 'm8-firmware.2', title: 'BIOS',
    summary: 'A legacy BIOS reads sector 0 of the boot disk (the MBR) into memory at 0x7C00 and jumps to it. It does so only if the sector ends with the bytes 0x55 0xAA.',
    prerequisites: ['m8-firmware.1'],
    intro: [
      'The **BIOS** (Basic Input/Output System) is the firmware of the original IBM PC of 1981, and legacy BIOS booting still works the same way. Two disk words first: **sector, LBA**. A sector is the smallest unit a disk reads or writes, traditionally 512 bytes. The LBA (Logical Block Address) numbers sectors 0, 1, 2 … from the start of the disk.',
      'After POST, the BIOS reads sector 0 of the boot disk into RAM at address `0x7C00` and jumps there, with the CPU still in real mode. It does this only if the last two bytes of the sector, at offsets 510 and 511, are `0x55` and `0xAA`: the **boot signature**. **No 55 AA, no boot:** the BIOS tries the next device in its boot order.',
      'That sector is the **MBR** (Master Boot Record). Bytes 0–445 are for boot code, bytes 446–509 hold a **partition table** of four 16-byte entries, and bytes 510–511 hold the signature. (Most MBRs also keep a 4-byte disk identifier at bytes 440–443, inside the code area.) Each entry says where a **partition**, a slice of the disk, starts and how many sectors it has, as 32-bit little-endian numbers (m1-endian). One byte, the **partition type**, says what it holds.',
      'The BIOS itself ignores the partition table and every filesystem. It only checks the signature and runs the code. A few hundred bytes are far too few for a real boot loader, so that code only loads a bigger next stage. Part 4 shows how GRUB does it.',
    ],
    terms: [
      { term: 'BIOS', meaning: 'Basic Input/Output System. The original PC firmware: it loads sector 0 of a disk and jumps to it.' },
      { term: 'Sector, LBA', meaning: 'A sector is the smallest unit a disk reads or writes (traditionally 512 bytes). LBA (Logical Block Address) numbers sectors 0, 1, 2 … from the start of the disk.' },
      { term: 'MBR', meaning: 'Master Boot Record: sector 0 of a BIOS-partitioned disk: boot code, four partition entries, signature 55 AA.' },
      { term: 'Boot signature', meaning: 'The bytes 0x55, 0xAA at offsets 510 and 511 of a boot sector.' },
      { term: 'Partition table', meaning: 'A list on the disk saying where each partition starts, how long it is and what it holds.' },
      { term: 'Partition type', meaning: 'One byte in an MBR entry that says what the partition holds: 0x83 Linux, 0x82 Linux swap, 0x07 NTFS/exFAT, 0xEF EFI System, 0xEE GPT protective.' },
    ],
    program: { note: 'Runs in the simulator. The program builds sector 0 of a model disk itself: one partition entry at byte 446 and the signature at 510. Step through the signature test, then into le32 and watch four bytes become one 32-bit number, lowest byte first. The address 0x7c00 is printed from a constant: it is where every BIOS puts the sector.', code: "#include <stdio.h>\n#include <stdint.h>\n\nuint8_t sector[512];        // sector 0 of a model disk; starts all zero\n\n// x86 stores multi-byte numbers little-endian: the lowest byte comes first.\nuint32_t le32(int at) {\n    return (uint32_t)sector[at] | ((uint32_t)sector[at + 1] << 8) |\n           ((uint32_t)sector[at + 2] << 16) | ((uint32_t)sector[at + 3] << 24);\n}\n\nint main(void) {\n    sector[446] = 0x80;          // partition entry 1: status 0x80 = bootable\n    sector[446 + 4] = 0x83;      // type 0x83 = Linux\n    sector[446 + 9] = 0x08;      // first sector: bytes 00 08 00 00\n    sector[446 + 14] = 0x20;     // sector count: bytes 00 00 20 00\n    sector[510] = 0x55;          // boot signature\n    sector[511] = 0xaa;\n\n    if (sector[510] != 0x55 || sector[511] != 0xaa) {\n        printf(\"no boot signature: the BIOS tries the next disk\\n\");\n        return 0;\n    }\n    printf(\"signature found: the BIOS copies 512 bytes to 0x%04x and jumps there\\n\", 0x7c00);\n    printf(\"entry 1: type 0x%02x, bootable %s, first sector %u, %u MiB\\n\", sector[450],\n           sector[446] == 0x80 ? \"yes\" : \"no\", (unsigned)le32(446 + 8), (unsigned)(le32(446 + 12) / 2048));\n    return 0;\n}\n" },
    internals: [
      "**Read an entry.** Each 16-byte MBR partition entry is: byte 0 status (`0x80` = bootable), bytes 1–3 the start as an old cylinder/head/sector (CHS) triple, byte 4 the partition type, bytes 5–7 the end in CHS form, bytes 8–11 the first sector (LBA) and bytes 12–15 the number of sectors, both 32-bit little-endian. Modern tools ignore the CHS fields and use the LBA ones.",
      "**Hit the limit.** The 32-bit sector count is the famous MBR limit: 2³² sectors × 512 bytes = 2 TiB. Disks larger than that need GPT (next part).",
      "**Call the BIOS.** A BIOS offers its services through software interrupts that work only in real mode: `INT 13h` reads disk sectors, `INT 10h` drives the display, `INT 15h` with `AX=E820h` returns the memory map. Boot code in the MBR uses INT 13h to load the next stage. Linux asks the BIOS for the memory map during its real-mode setup and never calls the BIOS again afterwards.",
    ],
    experiments: [
      'Example 1: entry 1\'s first-sector bytes are 00 08 00 00. Little-endian means the first byte is the lowest, so the value is 0x00000800 = 2048. Partitions usually start at sector 2048, which is 1 MiB, for alignment.',
      'Example 2: the sector-count bytes are 00 00 20 00, which is 0x00200000 = 2097152 sectors. 2097152 × 512 bytes = 1 GiB, so the program prints 1024 MiB (2048 sectors per MiB).',
      'Example 3: change sector[511] = 0xaa to sector[511] = 0x55. The test at offset 510 and 511 fails and the program prints "no boot signature: the BIOS tries the next disk". A real BIOS would skip this disk in the same way.',
      'Set the four sector-count bytes (sector[458] … sector[461]) to 0xff: the biggest partition an MBR can describe. Predict the MiB value before running.',
      'Change the type byte sector[450] to 0xee. That is the type a GPT disk puts in its protective MBR, the subject of the next part.',
    ],
    debug: {
      brief: 'A tool checks whether a disk is bootable. The sector clearly ends with the bytes 55 AA, yet the tool says "not bootable". Step through it and look at the printed value.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\n// The last 66 bytes of an MBR sector (example values): four empty\n// partition entries, then the boot signature bytes 0x55, 0xAA at offsets 510 and 511.\nuint8_t tail[66] = {\n    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,\n    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,\n    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,\n    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,\n    0x55, 0xaa\n};\n\nint main(void) {\n    // read bytes 510..511 as one 16-bit number, the way an x86 CPU would\n    uint16_t sig = (uint16_t)(tail[64] | (tail[65] << 8));\n    printf(\"signature value: 0x%04x\\n\", sig);\n    if (sig == 0x55aa) {\n        printf(\"bootable disk\\n\");\n    } else {\n        printf(\"not bootable\\n\");\n    }\n    return 0;\n}\n",
      hint: 'Which byte ends up in the low 8 bits of sig: tail[64] or tail[65]? Write the 16-bit value out in hex.',
      rootCause: 'The signature is the byte 0x55 at offset 510 followed by 0xAA at offset 511. Read as a little-endian 16-bit number, the first byte is the LOW byte, so the value is 0xAA55, not 0x55AA. The comparison with 0x55aa is never true. This is why documentation often calls the MBR signature "0xAA55": the same bytes, written as a little-endian word.',
      fix: 'Compare bytes, which has no byte-order question at all: `if (tail[64] == 0x55 && tail[65] == 0xaa)`. Or compare the little-endian word with `0xaa55`.',
    },
    quiz: [
      { q: 'What does a legacy BIOS do with sector 0 of the boot disk?', options: ['Copies its 512 bytes to address 0x7C00 and jumps there in real mode, if it ends with 55 AA', 'Reads the partition table and runs the bootable partition\'s kernel', 'Copies it to 0xFFFFFFF0 and resets the CPU', 'Checks a digital signature, then runs it in 64-bit mode'], answer: 0, explain: 'The BIOS only checks the two signature bytes, loads the sector to 0x7C00 and jumps to it. Everything else is up to the code in that sector.' },
      { q: 'An MBR entry has the first-sector bytes 00 08 00 00. Which sector does the partition start at?', options: ['524288', '2048', '8', '134217728'], answer: 1, explain: 'Little-endian: the bytes mean 0x00000800 = 2048.' },
      { q: 'What is the largest disk an MBR partition table can describe with 512-byte sectors?', options: ['2 GiB', '2 TiB', '8 TiB', 'No limit'], answer: 1, explain: '32-bit sector numbers: 2³² × 512 bytes = 2 TiB.' },
      { q: 'At which byte offsets of the sector does the boot signature sit?', options: ['510 and 511', '0 and 1', '446 and 447', '440 and 441'], answer: 0, explain: 'The last two bytes of the 512-byte sector: 0x55 at 510 and 0xAA at 511. The partition table starts at 446.' },
    ],
    practical: { task: 'In the program, change sector[446 + 14] = 0x20 to sector[446 + 14] = 0x40 and run. How many MiB does entry 1 have now?', accept: ['2048', '2048 mib'], hint: 'The count bytes are now 00 00 40 00. Divide the sector count by 2048.', explain: '0x00400000 = 4194304 sectors; 4194304 / 2048 = 2048 MiB, which is 2 GiB.' },
  }),

  L({
    id: 'm8-firmware.3', title: 'UEFI',
    summary: 'UEFI firmware reads the GPT partition table and a FAT filesystem. It starts a PE/COFF .efi program from the EFI System Partition.',
    prerequisites: ['m8-firmware.2'],
    intro: [
      '**UEFI** (Unified Extensible Firmware Interface) replaced the BIOS on most PCs and servers sold in the last decade. It is a small operating environment of its own. **A BIOS runs a few hundred bytes from sector 0; UEFI reads a filesystem and starts a program file.**',
      'UEFI disks use the **GPT** (GUID Partition Table); a **GUID** is a 128-bit identifier. Sector 0 holds a **protective MBR** with a single entry of type 0xEE covering the disk, so old MBR tools do not think the disk is empty. Sector 1 holds the GPT **header**, which starts with the 8 ASCII bytes `EFI PART`. The header says where the partition entries are (usually 128 entries of 128 bytes, from sector 2). Sector numbers are 64-bit, so the 2 TiB limit of the MBR is gone. A backup copy of the header and entries sits at the end of the disk.',
      'One partition is the **EFI System Partition** (**ESP**), formatted with FAT. The firmware keeps its boot settings in **NVRAM variables**: BootOrder and entries Boot0000, Boot0001 … Each entry names a file on the ESP, for example `\\EFI\\ubuntu\\shimx64.efi`. If no entry works, the firmware tries the fallback path `\\EFI\\BOOT\\BOOTX64.EFI`.',
      'The file is a **PE/COFF** executable, the same format as Windows programs. The firmware loads it and calls its entry point, on x86-64 already in 64-bit mode. With **Secure Boot** on, it first checks the file\'s digital signature.',
    ],
    terms: [
      { term: 'UEFI', meaning: 'Unified Extensible Firmware Interface: the modern firmware standard. It reads GPT and FAT, runs .efi programs and keeps boot entries in NVRAM.' },
      { term: 'GPT', meaning: 'GUID Partition Table: the UEFI partition format, with 64-bit sector numbers, usually 128 entries and a backup copy at the end of the disk.' },
      { term: 'GUID', meaning: 'Globally Unique Identifier: a 128-bit number. GPT uses one per partition type and one per partition.' },
      { term: 'Protective MBR', meaning: 'Sector 0 of a GPT disk: an MBR with one entry of type 0xEE covering the disk, to keep old tools away.' },
      { term: 'ESP', meaning: 'EFI System Partition: a FAT partition holding the .efi programs that UEFI firmware can run.' },
      { term: 'PE/COFF', meaning: 'The executable file format of Windows and of UEFI programs. Files start with the bytes "MZ".' },
      { term: 'NVRAM variables', meaning: 'Settings UEFI keeps in flash, such as BootOrder and the Boot#### entries.' },
      { term: 'Secure Boot', meaning: 'A UEFI feature: the firmware runs a boot program only if its signature matches a trusted key.' },
    ],
    lab: { id: 'm8-boot', props: { part: 'firmware', firmware: 'uefi' }, caption: 'The UEFI path from power-on to the kernel. Compare it with the BIOS path: which stages disappear, and which appear? The course machine boots with a BIOS, so this path has no captured log lines.' },
    program: { note: 'Runs in the simulator. The program builds a model GPT header at the real offsets with put(), then reads it back with get(), both little-endian. Step through the signature loop: the firmware also checks these 8 bytes before it trusts the rest of the header. The entry array size is entries × bytes per entry / 512.', code: "#include <stdio.h>\n#include <stdint.h>\n\nuint8_t lba1[92];           // a model GPT header (the real one sits in sector 1)\n\nvoid put(int at, uint64_t v, int n) {          // store n bytes, little-endian\n    for (int i = 0; i < n; i++) lba1[at + i] = (uint8_t)(v >> (8 * i));\n}\nuint64_t get(int at, int n) {                  // read n bytes, little-endian\n    uint64_t v = 0;\n    for (int i = n - 1; i >= 0; i--) v = (v << 8) | lba1[at + i];\n    return v;\n}\n\nint main(void) {\n    const char *sig = \"EFI PART\";\n    for (int i = 0; i < 8; i++) lba1[i] = (uint8_t)sig[i];\n    put(8, 0x00010000, 4);   // revision 1.0\n    put(32, 8388607, 8);     // backup header: last sector of a 4 GiB disk\n    put(72, 2, 8);           // partition entries start at sector 2\n    put(80, 128, 4);         // number of entries\n    put(84, 128, 4);         // bytes per entry\n\n    for (int i = 0; i < 8; i++)\n        if (lba1[i] != (uint8_t)sig[i]) { printf(\"not a GPT disk\\n\"); return 0; }\n    printf(\"EFI PART found, revision %u.%u\\n\", (unsigned)(get(8, 4) >> 16), (unsigned)(get(8, 4) & 0xffff));\n    printf(\"backup header at sector %llu\\n\", (unsigned long long)get(32, 8));\n    printf(\"entries: %u x %u bytes from sector %llu = %u sectors\\n\", (unsigned)get(80, 4),\n           (unsigned)get(84, 4), (unsigned long long)get(72, 8), (unsigned)(get(80, 4) * get(84, 4) / 512));\n    return 0;\n}\n" },
    internals: [
      "**Read the header.** GPT header fields used by the program, at their real offsets in sector 1: 0 signature `EFI PART` (8 bytes), 8 revision (4 bytes; 0x00010000 = 1.0), 12 header size (92), 16 CRC32 of the header, 24 this header's own sector, 32 the backup header's sector, 40 and 48 the first and last sector partitions may use, 56 the disk GUID, 72 the first sector of the entry array, 80 the number of entries, 84 the size of one entry, 88 CRC32 of the entry array. All numbers are little-endian. Firmware and tools check both CRC32 values and fall back to the backup copy if the primary one is damaged.",
      "**Read the entries.** Each 128-byte entry holds a partition type GUID, a unique GUID, the first and last sector (64-bit each), attribute flags and a name. The ESP's type GUID is C12A7328-F81F-11D2-BA4B-00A0C93EC93B. The course machine's 4.4 TB disk could not be described by an MBR at all; `lsblk` reports its partition table as `gpt`.",
      "**Hand over.** UEFI firmware offers **boot services** (memory allocation, file and disk access, drivers) that disappear when the operating system calls ExitBootServices(), and **runtime services** (variables, the clock, reset) that stay available. Secure Boot forms a chain: the firmware trusts keys in its database, typically including a Microsoft key; on Ubuntu the first program, shimx64.efi, is signed by Microsoft and carries Canonical's key, which it uses to check GRUB and the kernel. Details (optional): many UEFI firmwares can also boot the BIOS way through a CSM (Compatibility Support Module), but many recent PCs ship without one.",
    ],
    experiments: [
      'Example 1: put(8, 0x00010000, 4) stores the bytes 00 00 01 00. get(8, 4) reads them back as 0x00010000. The high 16 bits (>> 16) are 1 and the low 16 bits (& 0xffff) are 0, so the program prints revision 1.0.',
      'Example 2: 128 entries × 128 bytes = 16384 bytes = 32 sectors of 512 bytes. They start at sector 2, so they fill sectors 2–33. The first sector a partition can use is 34 (in practice tools start at 2048 for alignment).',
      'Example 3: a 4 GiB disk has 4 × 1024 × 1024 × 1024 / 512 = 8388608 sectors, numbered 0 to 8388607. The backup header sits in the last one, so the field at offset 32 holds 8388607.',
      'In the lab, switch between BIOS and UEFI and list the stages that only one of them has.',
      'Change one letter of sig, for example "EFI PART" to "EFI PARS", and run. The program stops at "not a GPT disk", as firmware would.',
    ],
    debug: {
      brief: 'This GPT reader should print "entries start at sector 2" and "number of entries: 128", but it prints two huge numbers.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nuint8_t lba1[92];           // a model GPT header\n\nuint64_t get(int at, int n) {                  // read n bytes from the header\n    uint64_t v = 0;\n    for (int i = 0; i < n; i++) v = (v << 8) | lba1[at + i];\n    return v;\n}\n\nint main(void) {\n    lba1[72] = 2;            // partition entries start at sector 2: bytes 02 00 00 00 00 00 00 00\n    lba1[80] = 128;          // 128 entries: bytes 80 00 00 00\n    printf(\"entries start at sector %llu\\n\", (unsigned long long)get(72, 8));\n    printf(\"number of entries: %llu\\n\", (unsigned long long)get(80, 4));\n    return 0;\n}\n",
      hint: 'Which byte does get() put in the highest position: lba1[at] or lba1[at + n - 1]? Compare with the byte order of GPT.',
      rootCause: 'GPT stores numbers little-endian, so the byte at the lowest offset is the LOWEST byte. This get() shifts the first byte up first, reading the bytes big-endian: 02 00 00 00 00 00 00 00 becomes 0x0200000000000000 = 144115188075855872, and 80 00 00 00 becomes 0x80000000 = 2147483648.',
      fix: 'Loop from the last byte down: for (int i = n - 1; i >= 0; i--) v = (v << 8) | lba1[at + i];',
    },
    quiz: [
      { q: 'What does UEFI firmware load to start an operating system?', options: ['Sector 0 of the disk, if it ends in 55 AA', 'A PE/COFF .efi program file from the FAT-formatted EFI System Partition', 'grub.cfg', 'The kernel file /boot/vmlinuz from the ext4 root filesystem, always'], answer: 1, explain: 'UEFI reads FAT and runs .efi programs named by its NVRAM boot entries (or the fallback \\EFI\\BOOT\\BOOTX64.EFI).' },
      { q: 'Where is the GPT header, and how does it start?', options: ['Sector 1, with the 8 bytes "EFI PART"', 'Sector 0, with the bytes 55 AA', 'The last sector only, with "GPT"', 'Sector 2048, with "MZ"'], answer: 0, explain: 'Sector 0 holds the protective MBR; the primary GPT header is in sector 1 and starts with "EFI PART". A backup copy is in the last sector.' },
      { q: 'Why does a GPT disk still have an MBR in sector 0?', options: ['So that old MBR-only tools see one partition of type 0xEE covering the disk instead of an empty disk', 'Because UEFI runs the code in it', 'It holds the GPT entries', 'It holds the backup GPT header'], answer: 0, explain: 'That is the protective MBR. UEFI ignores its code; it is there to protect the disk from tools that only know MBR.' },
      { q: 'Why can GPT describe disks larger than 2 TiB?', options: ['Its sector numbers are 64-bit instead of 32-bit', 'It uses 4096-byte sectors', 'It has 128 entries instead of 4', 'It keeps a backup copy'], answer: 0, explain: '2³² sectors × 512 bytes is the MBR limit. GPT\'s 64-bit sector numbers remove it.' },
    ],
    practical: { task: 'In the program, change put(80, 128, 4) to put(80, 256, 4) and run. How many sectors does the entry array take now?', accept: ['64', '64 sectors'], hint: 'entries × bytes per entry / 512.', explain: '256 × 128 = 32768 bytes, / 512 = 64 sectors.' },
  }),

  L({
    id: 'm8-firmware.4', title: 'Boot loader',
    summary: 'A boot loader such as GRUB loads the kernel and the initial RAM disk, then starts the kernel. On a BIOS machine it gets there in stages, because sector 0 has room for only 440 bytes of code.',
    prerequisites: ['m8-firmware.3'],
    intro: [
      'Whatever the firmware, it ends by starting a **boot loader**. Its job: show a menu, load two files into memory (vmlinuz, initrd.img: the kernel and the initial RAM disk), pass the **kernel command line** (settings such as `root=… ro quiet`), and jump to the kernel. On Linux the usual boot loader is **GRUB**.',
      'On a BIOS machine GRUB starts in **stages**, each one small enough to load the next. Stage 1 is **boot.img**. grub-install writes its code into bytes 0–439 of sector 0 and keeps the disk identifier, partition table and signature already there. 440 bytes of code cannot read a filesystem, so **boot.img never looks for files**. It holds a sector number in an 8-byte field at offset 0x5C and loads the first sector of core.img from there, which then loads the rest of core.img.',
      '**core.img** is GRUB\'s small kernel plus just the modules it needs to read the partition table and the filesystem that holds `/boot`. On an MBR disk it is written into the **MBR gap**, the unused sectors between sector 0 and the first partition. On a GPT disk it goes into a small **BIOS boot partition**. Once core.img runs, GRUB can read ordinary files: it loads `/boot/grub/grub.cfg` and further modules, shows the menu and loads the kernel.',
      'On UEFI none of these stages exist. The firmware runs `grubx64.efi` from the ESP (through shim when Secure Boot is on). That file is GRUB\'s core image built as a PE/COFF program.',
    ],
    terms: [
      { term: 'Boot loader', meaning: 'The program that loads the kernel and initial RAM disk into memory and starts the kernel with a command line.' },
      { term: 'GRUB', meaning: 'GRand Unified Bootloader, the usual Linux boot loader. Version 2 is meant whenever GRUB is said today.' },
      { term: 'boot.img', meaning: 'GRUB\'s first stage for BIOS: 440 bytes of code in sector 0 that load core.img from a fixed sector number.' },
      { term: 'core.img', meaning: 'GRUB\'s second stage: its kernel plus the disk and filesystem modules needed to reach /boot/grub.' },
      { term: 'MBR gap', meaning: 'The unused sectors between sector 0 and the first partition (sectors 1–2047 when it starts at 2048).' },
      { term: 'BIOS boot partition', meaning: 'A small GPT partition with no filesystem where GRUB puts core.img on a BIOS machine.' },
      { term: 'vmlinuz, initrd.img', meaning: 'The kernel image file and the initial RAM disk the boot loader loads next to it.' },
      { term: 'Kernel command line', meaning: 'A line of text settings the boot loader passes to the kernel, such as root=, ro and quiet.' },
    ],
    program: { note: 'Runs in the simulator. A model of sector 0 of an MBR disk after grub-install. The value at 0x5c is 1, as in the boot.img file shipped with GRUB; the partition starts at 2048. Step through: boot.img knows only a sector number, and the free room for core.img is the gap between sector 1 and the first partition. 2 sectors are 1 KiB.', code: "#include <stdio.h>\n#include <stdint.h>\n\nuint8_t mbr[512];           // sector 0 of a model MBR disk after grub-install\n\nuint64_t le(int at, int n) {                   // read n bytes, little-endian\n    uint64_t v = 0;\n    for (int i = n - 1; i >= 0; i--) v = (v << 8) | mbr[at + i];\n    return v;\n}\n\nint main(void) {\n    mbr[0x5c] = 1;           // boot.img's 8-byte field at 0x5c: where core.img starts\n    mbr[446 + 9] = 0x08;     // partition 1 starts at sector 2048 (bytes 00 08 00 00)\n    mbr[510] = 0x55;\n    mbr[511] = 0xaa;\n\n    uint64_t core = le(0x5c, 8), part1 = le(446 + 8, 4);\n    printf(\"stage 1: boot.img code, bytes 0..439 of sector 0\\n\");\n    printf(\"boot.img reads sector %llu: the start of core.img\\n\", (unsigned long long)core);\n    printf(\"room for core.img: sectors %llu..%llu = %llu KiB\\n\", (unsigned long long)core,\n           (unsigned long long)(part1 - 1), (unsigned long long)((part1 - core) / 2));\n    printf(\"stage 2: core.img reads /boot/grub/grub.cfg and loads the kernel\\n\");\n    return 0;\n}\n" },
    internals: [
      "**Install boot.img.** The boot.img file is 512 bytes, but grub-install does not copy all of it: it keeps bytes 440–509 of the existing sector 0 (disk identifier and partition table) and writes the code and the 55 AA signature around them. The 8-byte field at 0x5C is set to the sector where core.img starts. In the boot.img file on the course machine (/usr/lib/grub/i386-pc/boot.img) the field holds 01 00 00 00 00 00 00 00: sector 1, the start of the MBR gap.",
      "**Load core.img.** core.img begins with diskboot.img, one sector that uses the BIOS's INT 13h to load the rest of core.img; then comes a decompressor and the compressed GRUB kernel with its modules. Old disks partitioned by DOS tools start the first partition at sector 63, which leaves a gap of only 62 sectors (31 KiB), sometimes too small for a core.img that needs RAID or LVM modules. That is one reason modern tools start partitions at sector 2048.",
      "**Read /boot/grub.** The course machine has a BIOS (SeaBIOS) but a GPT disk, so core.img lives in the BIOS boot partition `vda1` (1 MiB, type GUID 21686148-6449-6E6F-744E-656564454649). The rest of GRUB comes from `/boot/grub/`: 289 module files in `/boot/grub/i386-pc` on the course machine. On UEFI, `grubx64.efi` has the core modules built in and reads the same kind of grub.cfg.",
    ],
    experiments: [
      'Example 1: the bytes at 0x5c are 01 00 00 00 00 00 00 00. Read little-endian as one 64-bit number, that is 1, so boot.img loads sector 1, the first sector after the MBR.',
      'Example 2: partition 1 starts at sector 2048, so core.img may use sectors 1 to 2047. 2047 sectors × 512 bytes = 1047552 bytes, a little under 1 MiB. Integer division prints 2047 / 2 = 1023 KiB.',
      'Example 3: on a GPT disk with a BIOS boot partition that starts at sector 2048, grub-install writes 2048 into the field at 0x5c: the bytes 00 08 00 00 00 00 00 00. boot.img still knows nothing about partitions. It just reads that sector.',
      'In the lab, follow the BIOS path from "MBR" to "kernel loaded" and name the GRUB stage at each step.',
    ],
    debug: {
      brief: 'A model installer copies GRUB\'s boot.img into sector 0 of a disk. Afterwards the disk\'s partition 1, which started at sector 2048, seems to start at sector 0.',
      code: "#include <stdio.h>\n#include <stdint.h>\n\nuint8_t disk0[512];          // sector 0 of the disk: already holds a partition table\nuint8_t bootimg[512];        // GRUB's boot.img file: 512 bytes (model: mostly zero)\n\nint main(void) {\n    disk0[446 + 9] = 0x08;   // partition 1 starts at sector 2048 (bytes 00 08 00 00)\n    bootimg[510] = 0x55;\n    bootimg[511] = 0xaa;\n\n    for (int i = 0; i < 512; i++)            // install: copy boot.img into sector 0\n        disk0[i] = bootimg[i];\n\n    unsigned start = (unsigned)disk0[454] | (unsigned)disk0[455] << 8 |\n                     (unsigned)disk0[456] << 16 | (unsigned)disk0[457] << 24;\n    printf(\"partition 1 starts at sector %u\\n\", start);\n    return 0;\n}\n",
      hint: 'Which bytes of sector 0 belong to the disk, not to GRUB? Compare the copy loop with that range.',
      rootCause: 'The loop copies all 512 bytes, including bytes 446–509 of boot.img, which are zero in this model. That overwrites the disk\'s partition table, so partition 1\'s start reads as 0. The real grub-install keeps bytes 440–509 of the existing sector for exactly this reason.',
      fix: 'Copy only the code and the signature: for (int i = 0; i < 440; i++) disk0[i] = bootimg[i]; then disk0[510] = 0x55; disk0[511] = 0xaa;',
    },
    quiz: [
      { q: 'Why does boot.img hold a sector number instead of the name of a file?', options: ['Its 440 bytes of code are too small to understand a filesystem', 'BIOS forbids file names', 'core.img has no name', 'File names are stored in the partition table'], answer: 0, explain: 'boot.img can only ask the BIOS to read sectors. Reading files needs filesystem code, which is in core.img.' },
      { q: 'On a BIOS machine with a GPT disk, where does GRUB put core.img?', options: ['In a small BIOS boot partition', 'In the protective MBR', 'In the EFI System Partition', 'In /boot/grub/grub.cfg'], answer: 0, explain: 'A GPT disk has its entries right after sector 1, so there is no MBR gap to use; GRUB uses a dedicated BIOS boot partition with no filesystem.' },
      { q: 'What does UEFI firmware run when it boots GRUB?', options: ['grubx64.efi from the ESP, possibly through shim', 'boot.img from sector 0', 'core.img from the MBR gap', 'grub.cfg'], answer: 0, explain: 'On UEFI there is no sector-0 stage: the firmware runs a PE/COFF program from the ESP.' },
      { q: 'What does the boot loader hand to the kernel besides the kernel image itself?', options: ['The initial RAM disk and the kernel command line', 'The MBR and the GPT header', 'The firmware flash contents', 'Nothing: the kernel finds everything itself'], answer: 0, explain: 'GRUB loads initrd.img next to vmlinuz and passes the command line, for example root=… ro quiet.' },
    ],
    practical: { task: 'Old DOS tools started the first partition at sector 63. In the program, replace mbr[446 + 9] = 0x08; with mbr[446 + 8] = 63; and run. How many KiB of room does core.img have?', accept: ['31', '31 kib'], hint: 'Sectors 1 to 62; 2 sectors are 1 KiB.', explain: '63 - 1 = 62 sectors = 31 KiB, much less than the 1023 KiB of a disk aligned at sector 2048.' },
  }),
];
