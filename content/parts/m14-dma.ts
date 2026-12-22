import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-dma split into 3 one-idea lessons: DMA, mapping a buffer, the IOMMU. Every program is a user-space
// MODEL that runs in the simulator (RAM, the bounce buffer and the IOMMU page tables are plain arrays).
// DMA API names were checked against Linux 6.1 (include/linux/dma-mapping.h, include/linux/dma-direction.h,
// kernel/dma/debug.c).
export const parts: Lesson[] = [
  L({
    id: 'm14-dma.1', title: 'DMA',
    summary: 'With direct memory access a device reads and writes system RAM itself. The CPU only tells it where and how much.',
    prerequisites: ['m14-mmio'],
    intro: [
      "Copying a 1500-byte packet out of a device through its registers would cost the CPU hundreds of slow MMIO reads. That is **PIO** (programmed I/O): the CPU carries every word itself.",
      "With **direct memory access (DMA)** the device does the carrying. Its **DMA engine** reads and writes system RAM over the PCIe bus while the CPU runs other code. The driver only tells the device where in memory the data should go (or come from) and how many bytes.",
      "That where is a **DMA address (dma_addr_t)**: the address as seen from the device's side of the bus. It is not the CPU's virtual address (a pointer). Depending on the system it may equal the physical address or be translated on the way. The next two parts show how the kernel produces it.",
      "The device reports the end of a transfer with a **done status**, usually a status bit and an interrupt. **Until the device reports done, the data in RAM may be missing or incomplete.** The driver must wait for that signal before it reads the buffer.",
    ],
    terms: [
      { term: 'DMA', meaning: 'Direct memory access: a device reads or writes RAM itself, without the CPU copying the data.' },
      { term: 'PIO', meaning: 'Programmed I/O: the CPU moves every word itself through device registers.' },
      { term: 'DMA address (dma_addr_t)', meaning: 'The address a device uses to reach memory. The driver writes it into a device register or descriptor.' },
      { term: 'DMA engine', meaning: 'The part of a device that performs the memory reads and writes.' },
      { term: 'Done status', meaning: 'A bit the device sets (often with an interrupt) when a transfer has finished.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: RAM is an array. The device copies a frame into it by itself (DMA).\nchar ram[64];                              // system memory\nconst char fifo[] = \"hello, dma\";          // a frame waiting inside the device\nunsigned reg_addr, reg_len, reg_status;    // device registers (MMIO)\nint mmio = 0;                              // CPU accesses to device registers\n\nvoid device_run(void) {                    // the device's DMA engine\n    for (unsigned i = 0; i < reg_len; i++) ram[reg_addr + i] = fifo[i];\n    reg_status = 1;                        // DONE, then (really) an interrupt\n}\n\nint main(void) {\n    reg_addr = 16; mmio++;                 // driver: where in RAM to put it\n    reg_len = sizeof fifo; mmio++;         // driver: how many bytes\n    device_run();                          // meanwhile the CPU runs other code\n    mmio++;                                // driver reads STATUS\n    if (reg_status == 1) printf(\"frame in RAM: %s\\n\", &ram[16]);\n    printf(\"register accesses with DMA: %d\\n\", mmio);\n    printf(\"one read per byte without DMA: %zu\\n\", sizeof fifo);\n    return 0;\n}\n", note: 'A MODEL: ram[] is system memory, fifo[] is a frame waiting inside the device, and reg_* are its registers. The driver writes two registers, the device copies the frame by itself (device_run), and the driver reads STATUS once. Watch mmio: 3 register accesses for an 11-byte frame, where one read per byte would need 11 (and 1500 for a full-size Ethernet frame).' },
    internals: [
      "**Transfer.** On PCIe, a DMA write is a **memory write transaction** that the device sends upstream. The root complex delivers it to the memory controller just like a CPU store. A DMA read is a request followed by a completion carrying the data. The CPU is not involved, apart from sharing the memory bandwidth.",
      "**Reach.** The range of addresses a device can drive is its **DMA mask**: a 32-bit device can only reach the lowest 4 GiB. A driver declares it once in probe with `dma_set_mask_and_coherent(&pdev->dev, DMA_BIT_MASK(64))` (or 32). The kernel uses it to decide whether a buffer can be used directly.",
      "**Caches.** On x86 PCIe is cache-coherent: device writes to RAM also update or invalidate the CPU caches, so the CPU never reads an old cached copy. Some ARM systems are not coherent. There the kernel must clean or invalidate cache lines around each transfer, which is one reason drivers go through the DMA API instead of handing addresses to devices themselves.",
    ],
    experiments: [
      'Example 1: in the program, `reg_addr = 16;` makes the frame land at ram[16], so printing `&ram[16]` shows `hello, dma`. Change it to 0 and print `ram` instead: the device writes wherever the driver points it.',
      'Example 2: a 1500-byte frame read through a 4-byte data register would need 375 MMIO reads, each a full round trip to the device. With DMA the driver needs the same 3 register accesses as for 11 bytes.',
      'Example 3: if `reg_len` were 70 while ram has 64 bytes, the model would write past the end of ram. A real device would also write past the buffer, corrupting whatever memory follows. The device does exactly what it is told, so the address and length must be right.',
    ],
    debug: {
      brief: 'The driver starts a receive DMA and prints the buffer, but it shows `(empty)` instead of the frame. Run the model.',
      code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL: the driver starts a DMA and reads the buffer straight away,\n// without waiting for the device's DONE status.\nchar ram[32] = \"(empty)\";\nunsigned reg_status = 0;\n\nvoid device_run(void) { strcpy(ram, \"hello\"); reg_status = 1; }\n\nint main(void) {\n    printf(\"driver reads: %s\\n\", ram);     // too early\n    device_run();                          // the device finishes later\n    return 0;\n}\n",
      hint: 'When does the device finish, and when does the driver read?',
      rootCause: 'The driver reads ram before the device has finished the transfer (reg_status is still 0). The buffer still holds its old contents; with a real device it could even be half written.',
      fix: 'Read the buffer only after the device reports done: run (or wait for) the transfer, then if (reg_status == 1) printf(...). Real drivers wait for the interrupt or check a done bit in memory.',
    },
    quiz: [
      { q: 'What does DMA save the CPU from doing?', options: ['Copying the data word by word through device registers', 'Running the device\'s firmware', 'Handling interrupts', 'Allocating the buffer'], answer: 0, explain: 'The device moves the data itself; the CPU only programs the address and length and handles completion.' },
      { q: 'What does a driver give the device so it knows where to write?', options: ['A DMA address (dma_addr_t)', 'A C pointer from kmalloc', 'A file descriptor', 'The BAR number'], answer: 0, explain: 'The device needs an address valid on its side of the bus. A C pointer is a CPU virtual address and means nothing to the device.' },
      { q: 'When may the driver read a receive buffer the device is filling?', options: ['After the device reports the transfer is done', 'As soon as it has written the address register', 'At any time; DMA is instant', 'Only before the transfer starts'], answer: 0, explain: 'Until done, the data may be missing or partial.' },
      { q: 'A device has a 32-bit DMA mask. What does that mean?', options: ['It can only reach memory below 4 GiB by itself', 'It transfers 32 bytes at a time', 'It has 32 DMA channels', 'It needs 32 interrupts'], answer: 0, explain: 'The mask is the range of addresses the device can drive. For RAM above 4 GiB the kernel must help (bounce buffers or an IOMMU).' },
    ],
    practical: { task: 'In the program, how many accesses to device registers does the driver make (the value printed for mmio)?', accept: ['3', 'three'], hint: 'Count the mmio++ lines.', explain: 'Two writes (address and length) and one status read: 3, however long the frame is.' },
  }),

  L({
    id: 'm14-dma.2', title: 'Map a buffer',
    summary: 'dma_map_single turns a buffer into a DMA address and hands it to the device. The CPU may touch it again only after unmap or sync, and every mapping must be checked with dma_mapping_error.',
    prerequisites: ['m14-dma.1'],
    intro: [
      "The kernel's **DMA API** produces DMA addresses. `dma_map_single(dev, ptr, len, dir)` takes an existing buffer, such as a packet, and returns a `dma_addr_t` for one transfer: a **streaming mapping**. The **DMA direction** says who writes: `DMA_TO_DEVICE` (the device reads it, for transmit), `DMA_FROM_DEVICE` (the device writes it, for receive) or `DMA_BIDIRECTIONAL`.",
      "Mapping can fail, for example when no IOMMU space or bounce buffer is left. **Test every mapping with dma_mapping_error() before it goes to the device.** A failed mapping must never be used.",
      "A mapping is an **ownership handoff**. After dma_map_single the buffer belongs to the device. The CPU must not read or write it until `dma_unmap_single()` gives it back, or a sync lends it back: `dma_sync_single_for_cpu()` to the CPU, `dma_sync_single_for_device()` back to the device. On some systems the API copies data through a **bounce buffer (swiotlb)** at those points, so touching the buffer outside them reads stale data or loses writes.",
      "Memory that both sides use all the time, such as a ring of descriptors, comes from `dma_alloc_coherent(dev, size, &dma_handle, GFP_KERNEL)` instead. That is **coherent memory**: the CPU and device may access it at any time, with no map, unmap or sync.",
    ],
    terms: [
      { term: 'DMA API', meaning: 'The kernel functions that give devices DMA addresses and manage buffer ownership.' },
      { term: 'Streaming mapping', meaning: 'A temporary mapping of an existing buffer for a transfer, with map/unmap/sync handoffs.' },
      { term: 'Coherent memory', meaning: 'Memory from dma_alloc_coherent that CPU and device can both access at any time.' },
      { term: 'DMA direction', meaning: 'DMA_TO_DEVICE (device reads), DMA_FROM_DEVICE (device writes) or DMA_BIDIRECTIONAL.' },
      { term: 'dma_mapping_error()', meaning: 'Tests whether a returned dma_addr_t is the error value. Must be called on every mapping.' },
      { term: 'Bounce buffer (swiotlb)', meaning: 'A buffer the device can reach. The DMA API copies data between it and the real buffer.' },
      { term: 'Sync', meaning: 'dma_sync_single_for_cpu/_for_device: move ownership without unmapping.' },
    ],
    program: { code: "#include <stdio.h>\n#include <string.h>\n\nenum dir { TO_DEVICE, FROM_DEVICE };\nchar bounce[16];                           // MODEL: the only memory the device can reach\nint busy = 0;                              // one bounce slot, in use or not\n\nint dma_map(char *buf, enum dir d) {       // returns a bus address, or -1\n    if (busy) return -1;                   // like DMA_MAPPING_ERROR\n    if (d == TO_DEVICE) memcpy(bounce, buf, 16);\n    busy = 1;\n    return 0x1000;\n}\nvoid dma_unmap(char *buf, enum dir d) {\n    if (d == FROM_DEVICE) memcpy(buf, bounce, 16);   // the device's data comes back\n    busy = 0;\n}\n\nint main(void) {\n    char rx[16] = \"(old data)\", rx2[16] = \"\";\n    if (dma_map(rx, FROM_DEVICE) < 0) return 1;      // dma_mapping_error()\n    strcpy(bounce, \"hello\");               // the device DMA-writes a frame\n    printf(\"before unmap: %s\\n\", rx);      // not allowed: the device owns rx\n    printf(\"map rx2: %s\\n\", dma_map(rx2, FROM_DEVICE) < 0 ? \"error, checked\" : \"ok\");\n    dma_unmap(rx, FROM_DEVICE);\n    printf(\"after unmap:  %s\\n\", rx);\n    return 0;\n}\n", note: 'A MODEL of what swiotlb does: bounce[] is the only memory the device can reach, and there is one bounce slot. Watch three things: reading rx before unmap still shows "(old data)" (the device\'s data is in the bounce buffer); mapping a second buffer fails and the program checks it, as dma_mapping_error() would; after unmap, the received "hello" is in rx.' },
    internals: [
      "**Map and unmap.** Driver-side code for one receive buffer (Linux 6.x API, listing; not runnable here):\n`dma = dma_map_single(&pdev->dev, buf, BUF_LEN, DMA_FROM_DEVICE);`\n`if (dma_mapping_error(&pdev->dev, dma)) goto drop;`\n`rx_desc->addr = cpu_to_le64(dma);                 /* device now owns buf */`\n`/* … device writes, reports done, interrupt … */`\n`dma_unmap_single(&pdev->dev, dma, BUF_LEN, DMA_FROM_DEVICE);   /* CPU owns it again */`\nDrivers that recycle buffers keep the mapping and call `dma_sync_single_for_cpu()` / `dma_sync_single_for_device()` instead of unmapping each time.",
      "**Platform.** What map and unmap really do depends on the platform. On x86 with coherent PCIe and no IOMMU they are nearly free (the DMA address is the physical address). On non-coherent ARM they clean or invalidate cache lines. With swiotlb they copy through bounce buffers. With an IOMMU they create and remove page-table entries. The same driver code is correct in all four cases only if it follows the ownership rules and uses the right direction.",
      "**Debug.** With CONFIG_DMA_API_DEBUG the kernel checks drivers at run time. It reports direction mismatches, unmapping with a different size, and a mapping whose error was never checked (the message is \"device driver failed to check map error\" in Linux 6.1). In Linux 6.1 the error value is DMA_MAPPING_ERROR, all bits set, but drivers must call dma_mapping_error() rather than compare.",
    ],
    experiments: [
      'Example 1: the line `printf("before unmap: %s\\n", rx);` prints `(old data)` although the device already wrote "hello". With a bounce buffer the CPU\'s buffer is only updated at unmap (or sync for the CPU). Reading earlier breaks the ownership rule and sees stale data.',
      'Example 2: `dma_map(rx2, FROM_DEVICE)` returns -1 because the only bounce slot is in use. A driver that skipped the check would write -1 (in the kernel, DMA_MAPPING_ERROR) into a descriptor, and the device would DMA to a bogus address. Checking lets the driver drop that one packet instead.',
      'Example 3: a transmit buffer is mapped DMA_TO_DEVICE, so the copy into the bounce buffer happens at map time. If the CPU changes the buffer after mapping, the device sends the old contents. The CPU must finish writing before it maps, or call dma_sync_single_for_device after changing it.',
    ],
    debug: {
      brief: 'A receive path never sees the frame the device wrote: the buffer still holds its old contents. Run the model.',
      code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL (bounce buffer): a receive buffer mapped with the wrong direction.\nenum dir { TO_DEVICE, FROM_DEVICE };\nchar bounce[32];\n\nvoid dma_map(char *buf, enum dir d) {\n    if (d == TO_DEVICE) memcpy(bounce, buf, 32);\n}\nvoid dma_unmap(char *buf, enum dir d) {\n    if (d == FROM_DEVICE) memcpy(buf, bounce, 32);   // copy back only for RX\n}\n\nint main(void) {\n    char rx[32] = \"(old data)\";\n    dma_map(rx, TO_DEVICE);                // bug: this buffer is for receiving\n    strcpy(bounce, \"hello\");               // the device DMA-writes a frame\n    dma_unmap(rx, TO_DEVICE);\n    printf(\"driver sees: %s\\n\", rx);\n    return 0;\n}\n",
      hint: 'Which direction was the buffer mapped with, and what does unmap do for that direction?',
      rootCause: 'The RX buffer was mapped DMA_TO_DEVICE. For that direction, unmap has nothing to copy back (and on non-coherent systems would not invalidate the cache), so the CPU never sees what the device wrote. With an IOMMU the mapping would even be read-only for the device, and its write would fault.',
      fix: 'Map receive buffers DMA_FROM_DEVICE (or DMA_BIDIRECTIONAL if both sides write) and use the same direction for unmap and sync.',
    },
    quiz: [
      { q: 'After dma_map_single(dev, buf, len, DMA_FROM_DEVICE), when may the CPU read buf?', options: ['After dma_unmap_single or dma_sync_single_for_cpu', 'Immediately', 'Never again', 'Only from an interrupt handler'], answer: 0, explain: 'Until then the device owns the buffer; reading earlier may return stale data (bounce buffers, caches).' },
      { q: 'What must a driver do with the value dma_map_single returns, before giving it to the device?', options: ['Check it with dma_mapping_error()', 'Compare it with NULL', 'Convert it with virt_to_phys()', 'Nothing; mapping cannot fail'], answer: 0, explain: 'Mapping can fail (no IOMMU space, no bounce buffer). dma_mapping_error() is the only correct test.' },
      { q: 'Which allocation suits a descriptor ring that driver and device both read and write all the time?', options: ['dma_alloc_coherent', 'dma_map_single on a stack buffer', 'kmalloc plus virt_to_phys()', 'ioremap'], answer: 0, explain: 'Coherent memory is shared continuously without map/unmap handoffs.' },
      { q: 'Which direction should a transmit buffer be mapped with?', options: ['DMA_TO_DEVICE', 'DMA_FROM_DEVICE', 'DMA_NONE', 'It does not matter'], answer: 0, explain: 'For transmit the device reads the buffer: the data goes to the device.' },
    ],
    practical: { task: 'Name the DMA direction constant for a buffer that the device writes and the CPU reads (a receive buffer).', accept: ['dma_from_device'], hint: 'The data comes from the device.', explain: 'DMA_FROM_DEVICE. A transmit buffer is DMA_TO_DEVICE.' },
  }),

  L({
    id: 'm14-dma.3', title: 'IOMMU',
    summary: 'An IOMMU translates the DMA addresses a device uses into physical addresses through per-device page tables. It blocks any access that is not mapped or not permitted.',
    prerequisites: ['m14-dma.2'],
    intro: [
      "An **IOMMU** (Intel VT-d, AMD-Vi, Arm SMMU) sits between devices and memory. **It does for devices what the MMU does for programs.** The DMA address a device uses is an **IOVA** (I/O virtual address). The IOMMU translates it to a physical address by walking a page table that belongs to that device, and checks the page's read and write permissions.",
      "Each **page table entry (PTE)** maps one IOVA page to one physical page, with read and write permission bits. The IOMMU keeps recent translations in a cache, the **IOTLB**.",
      "When a driver calls dma_map_single on a system with an IOMMU, the DMA API picks a free IOVA and writes entries that point it at the buffer's physical pages, with the permissions the direction needs. Then it returns the IOVA. Unmap removes the entries again.",
      "**Anything not mapped is blocked.** A buggy or malicious device cannot read or write memory the driver did not give it: the access becomes an **IOMMU fault**, which the kernel logs. The IOMMU also lets a device with a 32-bit DMA mask reach buffers anywhere in RAM, because the IOVA can be low even if the physical page is high.",
    ],
    terms: [
      { term: 'IOMMU', meaning: 'Hardware that translates and checks device DMA addresses with per-device page tables.' },
      { term: 'IOVA', meaning: 'I/O virtual address: the DMA address a device uses when an IOMMU translates it.' },
      { term: 'Page table entry (PTE)', meaning: 'One entry mapping an IOVA page to a physical page, with read/write permission bits.' },
      { term: 'IOMMU fault', meaning: 'A blocked device access to an unmapped or wrongly-permissioned IOVA. The kernel logs it.' },
      { term: 'IOTLB', meaning: 'The IOMMU\'s cache of recent translations.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL of an IOMMU walk. IOVA bits 19:16 = directory index,\n// bits 15:12 = table index, bits 11:0 = offset in the 4 KiB page.\n#define R 1\n#define W 2\nunsigned dir[16];                  // entry: table number + 1 (0 = not present)\nunsigned table[2][16];             // entry: physical page address | permissions\n\nvoid dma(unsigned iova, int write) {\n    unsigned d = (iova >> 16) & 15, t = (iova >> 12) & 15, off = iova & 0xfff;\n    printf(\"%s 0x%05x: \", write ? \"write\" : \"read \", iova);\n    if (dir[d] == 0 || table[dir[d] - 1][t] == 0) { printf(\"fault, not mapped\\n\"); return; }\n    unsigned pte = table[dir[d] - 1][t];\n    if (!(pte & (write ? W : R))) { printf(\"fault, no permission\\n\"); return; }\n    printf(\"phys 0x%08x\\n\", (pte & ~0xfffu) | off);\n}\n\nint main(void) {\n    dir[3] = 1;                            // directory slot 3 -> table 0\n    table[0][4] = 0x7a2b5000 | R | W;      // RX buffer page: device may write\n    table[0][5] = 0x1c004000 | R;          // TX buffer page: device may only read\n    dma(0x34010, 1);\n    dma(0x35020, 0);\n    dma(0x35020, 1);\n    dma(0x90000, 0);\n    return 0;\n}\n", note: 'A MODEL of a two-level IOMMU table walk. The IOVA is split like a CPU virtual address: bits 19:16 pick a directory entry, bits 15:12 pick an entry in that table, and the low 12 bits are the offset kept in the physical address. Watch the writable RX page translate, the read-only TX page allow a read but fault on a write, and an unmapped IOVA fault.' },
    internals: [
      "**Walk.** Real IOMMU tables are deeper than this model. Intel VT-d uses tables shaped like x86-64 paging: 4 KiB pages, 512 entries per level and several levels (commonly 4). The IOMMU finds the right table through the device's **requester ID** (its bus:device.function), so each device or group of devices has its own address space.",
      "**Cache.** Recent translations are cached in the IOTLB. Unmapping must invalidate them, which is why fast drivers recycle mapped buffers and Linux batches invalidations (\"lazy\" mode).",
      "**Fault.** A blocked access is logged instead of corrupting memory: for example a line like \"DMAR: [DMA Write NO_PASID] Request device [01:00.0] fault addr … [fault reason …]\" on Intel or \"Event logged [IO_PAGE_FAULT …]\" on AMD (formats from Linux 6.1). Whether a machine has an IOMMU enabled shows in sysfs: /sys/class/iommu lists the IOMMU units, and a device's directory has an iommu_group link. On the course VM /sys/class/iommu is empty, so there DMA addresses are physical addresses.",
      "**Rule.** A driver must never give a device a CPU pointer, or a physical address from virt_to_phys(): neither goes through the IOMMU or bounce buffering. Only the dma_addr_t the DMA API returned is valid. The IOMMU is also what makes VFIO (giving a device to a virtual machine or a user-space driver such as DPDK) safe: the device's table maps only that guest's or process's memory.",
    ],
    experiments: [
      'Example 1: `dma(0x34010, 1)`: bits 19:16 are 3 (directory slot 3, which points to table 0), bits 15:12 are 4 (entry 4: page 0x7a2b5000, read and write), offset 0x010. The write goes to physical 0x7a2b5010.',
      'Example 2: `dma(0x35020, 1)` finds entry 5, the TX page, which has only R. The write is blocked with a permission fault. That is exactly what protects a transmit buffer from a device that misbehaves.',
      'Example 3: `dma(0x90000, 0)`: directory slot 9 is 0 (not present), so the walk stops at the first level and the access faults. Nothing was mapped there, so the device can reach nothing there.',
    ],
    debug: {
      brief: 'On a machine with an IOMMU, a NIC\'s receive DMA always faults, though the buffer was mapped. Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: the IOMMU maps IOVA 0x34000 to the RX buffer at physical 0x7a2b5000.\n// The driver gives the device the buffer's PHYSICAL address instead.\nunsigned map_iova = 0x34000, map_phys = 0x7a2b5000;\n\nvoid device_write(unsigned addr) {\n    if ((addr & ~0xfffu) == map_iova) printf(\"write to 0x%x: lands at 0x%x\\n\", addr, map_phys | (addr & 0xfff));\n    else printf(\"write to 0x%x: IOMMU fault, not mapped\\n\", addr);\n}\n\nint main(void) {\n    unsigned desc_addr = map_phys;         // bug: should be the dma_addr_t (IOVA)\n    device_write(desc_addr);\n    return 0;\n}\n",
      hint: 'Which address did the driver write into the descriptor: the one the mapping returned, or another one?',
      rootCause: 'The driver gave the device the buffer\'s physical address (as virt_to_phys() would). The device\'s addresses go through the IOMMU, and that physical address is not a mapped IOVA, so the access is blocked. Without an IOMMU the same bug can appear to work, which is how it slips through.',
      fix: 'Write the dma_addr_t that dma_map_single returned (here map_iova, 0x34000) into the descriptor, and never use virt_to_phys() for DMA.',
    },
    quiz: [
      { q: 'With an IOMMU, a device writes to an IOVA that is mapped read-only. What happens?', options: ['The IOMMU blocks it and the kernel logs a fault', 'The write goes to physical address 0', 'The CPU gets a page fault', 'The device resets'], answer: 0, explain: 'Permissions are checked per page. Violations are blocked and logged (DMAR on Intel, IO_PAGE_FAULT on AMD).' },
      { q: 'How does the IOMMU know which page table to use for a DMA access?', options: ['From the requester ID (bus:device.function) of the device', 'From the CPU that runs the driver', 'From the IOVA\'s top bit', 'It uses one table for all devices'], answer: 0, explain: 'Each device or group of devices has its own address space, found by its requester ID.' },
      { q: 'In the model, what does dma(0x35020, 0) print?', options: ['read  0x35020: phys 0x1c004020', 'read  0x35020: fault, no permission', 'read  0x35020: fault, not mapped', 'read  0x35020: phys 0x7a2b5020'], answer: 0, explain: 'Directory 3 -> table 0, entry 5 is the TX page 0x1c004000 with R, and reads are allowed; the offset 0x020 is kept.' },
      { q: 'Why can a device with a 32-bit DMA mask reach a buffer above 4 GiB when an IOMMU is used?', options: ['The DMA API gives it a low IOVA that the IOMMU maps to the high physical page', 'The IOMMU widens the bus to 64 bits', 'The buffer is moved below 4 GiB', 'It cannot'], answer: 0, explain: 'The device only ever sees the IOVA, which can be chosen within its mask.' },
    ],
    practical: { task: 'In the model, an IOVA is 0x3400c. What physical address does the walk return? (hex, like 0x7a2b5010)', accept: ['0x7a2b500c', '7a2b500c'], hint: 'Directory 3, entry 4, offset 0x00c.', explain: 'Entry 4 of table 0 is the page 0x7a2b5000; adding the offset 0x00c gives 0x7a2b500c.' },
  }),
];
