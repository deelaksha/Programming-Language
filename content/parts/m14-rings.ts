import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 14, status: 'ready' });

// m14-rings split into 3 one-idea lessons: the descriptor ring, the receive queue, the transmit queue.
// Every program is a user-space MODEL over static arrays and runs in the simulator. Kernel names (dma_wmb,
// writel, netif_stop_queue, netif_wake_queue, E1000_*_STAT_DD, E1000_TXD_CMD_RS) were checked against
// Linux 6.1 (drivers/net/ethernet/intel/e1000/, Documentation/memory-barriers.txt).
export const parts: Lesson[] = [
  L({
    id: 'm14-rings.1', title: 'Descriptor ring',
    summary: 'A descriptor ring is a circular array of small records shared by a driver and a device. It has a head index, a tail index and an ownership rule.',
    prerequisites: ['m14-dma', 'm14-irq', 'm7-queue'],
    intro: [
      "A network card handles millions of packets per second, too many to set up each transfer with register writes. Instead, driver and device share a **descriptor ring**: a circular array in coherent DMA memory. Each **descriptor** is a small record describing one buffer: its DMA address, a length and a status field.",
      "It works like the circular queue from m7-queue, a conveyor belt in a loop. The two positions are the **head / tail** pair: one side adds at the tail, the other takes at the head. Both indexes wrap around: after slot N - 1 comes slot 0, computed as `(i + 1) % N`. That **wrap-around** is what makes the array a ring.",
      "The ring is empty when head == tail. The **ring full** test is `(tail + 1) % N == head`: one slot always stays empty, so that full and empty look different. **A ring of N slots carries at most N - 1 buffers.**",
      "Each descriptor also has an **owner**, the driver or the device, and only the owner may read or write it. Many devices keep an **ownership bit (OWN)** in the status field. The driver fills in the descriptor and sets OWN last to hand it over; the device clears it when it is finished, handing it back.",
    ],
    terms: [
      { term: 'Descriptor', meaning: 'A small record in DMA memory describing one buffer: DMA address, length, status bits.' },
      { term: 'Descriptor ring', meaning: 'A circular array of descriptors shared between a driver and a device.' },
      { term: 'Head / tail', meaning: 'The index where the consumer takes the next descriptor, and the index where the producer adds the next one.' },
      { term: 'Wrap-around', meaning: 'Going from the last slot back to slot 0: next = (i + 1) % N.' },
      { term: 'Ownership bit (OWN)', meaning: 'A status bit saying the device currently owns the descriptor; the driver sets it last, the device clears it.' },
      { term: 'Ring full', meaning: '(tail + 1) % N == head: one slot is kept empty so full and empty differ.' },
    ],
    program: { code: "#include <stdio.h>\n\n#define N 4\n#define OWN 0x80                       // status bit: 1 = the device owns the descriptor\nstruct desc { unsigned addr, status; } ring[N];   // MODEL: the ring is a static array\nint head = 0, tail = 0;                // device takes at head, driver fills at tail\n\nvoid post(unsigned addr) {             // driver side\n    if ((tail + 1) % N == head) { printf(\"post 0x%x: ring full\\n\", addr); return; }\n    ring[tail].addr = addr;            // fill the descriptor first...\n    ring[tail].status = OWN;           // ...and hand it over last\n    printf(\"post 0x%x in slot %d\\n\", addr, tail);\n    tail = (tail + 1) % N;             // wraps from N - 1 back to 0\n}\nvoid device_take(void) {               // device side\n    if (!(ring[head].status & OWN)) { printf(\"device: slot %d not mine, stop\\n\", head); return; }\n    printf(\"device uses slot %d (0x%x)\\n\", head, ring[head].addr);\n    ring[head].status = 0;             // give it back to the driver\n    head = (head + 1) % N;\n}\nint main(void) {\n    for (unsigned i = 0; i < 4; i++) post(0x1000 + i * 0x800);\n    device_take(); device_take();\n    post(0x9000); post(0xa000);\n    for (int i = 0; i < 4; i++) device_take();\n    return 0;\n}\n", note: 'A MODEL: ring[] is a static array of 4 descriptors; head and tail are plain ints. Watch the fourth post find the ring full with only 3 buffers in it, the tail wrap from slot 3 to slot 0, and the device stop at slot 1 because its OWN bit is clear.' },
    internals: [
      "**Allocate.** In a real driver the ring is allocated with dma_alloc_coherent, which returns both a CPU pointer (used by the driver) and a dma_addr_t (written into the device's ring base address registers, together with the ring length). From then on both sides use the same memory without map or unmap.",
      "**Hand over.** Ownership is an ordering promise. The driver must write the address and length before the OWN bit, and the device must see them in that order. On CPUs that may reorder stores, Linux drivers put `dma_wmb()` between the two (the example in Documentation/memory-barriers.txt does exactly this: write the data, dma_wmb(), then `desc->status = DEVICE_OWN`).",
      "**Take back.** Reading works the other way: check that the driver owns the descriptor first, then `dma_rmb()`, then read the rest.",
      "**Other designs.** Keeping one slot empty is not the only design. Some devices (NVMe completion queues, many modern NICs) put a phase or wrap bit in each entry that flips on every lap, so the ring can be completely full and new entries are recognised without any index.",
    ],
    experiments: [
      'Example 1: with N = 4, head = 0 and tail = 3, `(3 + 1) % 4 == 0` is true, so the ring is full with 3 descriptors. Posting a fourth would make tail == head, which would look exactly like an empty ring.',
      'Example 2: after the device takes slots 0 and 1, head is 2. Posting 0x9000 uses slot 3, and tail becomes `(3 + 1) % 4 = 0`; posting 0xa000 then uses slot 0 again. The array is reused in a circle.',
      'Example 3: the device stops at slot 1 with "not mine": slot 1 was given back (OWN cleared) and not posted again. The device does not need the driver\'s tail index to know where to stop; the OWN bit tells it.',
    ],
    debug: {
      brief: 'A driver counts its posts and treats the ring as full only when all 4 slots are used. After 4 posts into the 4-slot ring, the device uses none of the buffers. Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: a 4-slot ring. The device compares indexes: it has work while head != tail.\n#define N 4\nunsigned ring[N];\nint head = 0, tail = 0, count = 0;\n\nvoid post(unsigned addr) {\n    if (count == N) { printf(\"ring full\\n\"); return; }   // bug: lets all N slots fill\n    ring[tail] = addr;\n    tail = (tail + 1) % N;\n    count++;\n}\n\nint main(void) {\n    for (unsigned i = 1; i <= 4; i++) post(i * 0x1000);\n    printf(\"head %d, tail %d\\n\", head, tail);\n    int used = 0;\n    while (head != tail) { used++; head = (head + 1) % N; }   // the device\n    printf(\"device used %d buffers\\n\", used);\n    return 0;\n}\n",
      hint: 'After four posts into four slots, where is tail?',
      rootCause: 'The driver fills all 4 slots, so tail wraps back to 0, equal to head. head == tail is also how "empty" looks, so a device that compares indexes sees an empty ring and the 4 buffers are never used.',
      fix: 'Test for full with if ((tail + 1) % N == head) before posting (instead of count == N), so one slot always stays empty.',
    },
    quiz: [
      { q: 'A ring has N = 8, head = 3 and tail = 2. Is it full, empty, or neither?', options: ['Full', 'Empty', 'Neither', 'Invalid state'], answer: 0, explain: '(2 + 1) % 8 = 3 == head, so the ring is full: 7 descriptors in use, one slot kept empty.' },
      { q: 'What is the next index after 7 in a ring of 8 slots?', options: ['0', '8', '7', '1'], answer: 0, explain: '(7 + 1) % 8 = 0: the index wraps around.' },
      { q: 'Why does the driver set the OWN bit after writing the address and length?', options: ['So the device never sees a descriptor it owns with half-written fields', 'Because OWN is in a different BAR', 'To save memory', 'It does not matter'], answer: 0, explain: 'OWN is the handoff signal. Set last (with dma_wmb() before it), it guarantees the rest is complete.' },
      { q: 'How many buffers can a ring of 256 descriptors hold at most, if one slot is kept empty?', options: ['255', '256', '128', '257'], answer: 0, explain: 'N - 1 = 255: full is (tail + 1) % N == head.' },
    ],
    practical: { task: 'Write the C condition that is true when a ring of N slots with indexes head and tail is full (one slot kept empty).', accept: ['(tail + 1) % n == head', '(tail+1)%n==head', 'head == (tail + 1) % n', 'head==(tail+1)%n'], hint: 'Advance tail by one with wrap-around and compare.', explain: '(tail + 1) % N == head. Empty is head == tail.' },
  }),

  L({
    id: 'm14-rings.2', title: 'Receive queue',
    summary: 'On receive, the driver posts empty buffers by moving the tail. The device fills them and sets DD; the driver cleans, refills and rings the doorbell.',
    prerequisites: ['m14-rings.1'],
    intro: [
      "An **RX queue** (receive queue) is a descriptor ring whose descriptors point to empty buffers, mapped DMA_FROM_DEVICE. On e1000-style NICs its two indexes are device registers, **RDH / RDT**: the device advances the head (RDH) as it fills descriptors, and the driver writes the tail (RDT) to give it more. The device owns the descriptors from head up to, but not including, tail. Writing the tail register is the **doorbell**: it tells the device that new buffers are ready.",
      "When a frame arrives, the device DMAs it into the buffer at head, writes the length into the descriptor, and sets the **DD bit** (descriptor done) in its status last. If head has reached tail, the device has no buffer and must **drop** the frame.",
      "The driver keeps its own two indexes, **next_to_clean / next_to_use**: the next descriptor to check, and the next one to refill. In its poll it checks DD in memory (cheap) instead of reading RDH (a slow MMIO read). It passes each finished buffer up the stack, clears the status, puts a fresh buffer in the slot (**refill**), and finally writes the new tail once.",
    ],
    terms: [
      { term: 'RX queue', meaning: 'A receive descriptor ring with its registers and interrupt.' },
      { term: 'RDH / RDT', meaning: 'e1000 receive head and tail registers: the device advances RDH, the driver writes RDT.' },
      { term: 'DD bit', meaning: 'Descriptor done: set by the device in the status after it has written data and length (bit 0 on e1000).' },
      { term: 'next_to_clean / next_to_use', meaning: 'Driver-side indexes: next descriptor to check for completion, next to refill.' },
      { term: 'Refill', meaning: 'Putting a fresh empty buffer into a descriptor the driver has processed.' },
      { term: 'Doorbell', meaning: 'An MMIO write (here, to the tail register) telling the device new work is available.' },
    ],
    program: { code: "#include <stdio.h>\n\n#define N 4                                    // MODEL: the device owns RDH up to, not including, RDT\n#define DD 1                                   // status: descriptor done\nint addr[N], len[N], status[N];\nint rdh = 0, rdt = 0;                          // device registers: head and tail\nint ntc = 0, ntu = 0, next_buf = 0x3000;       // driver: next_to_clean, next_to_use\n\nvoid refill(void) {                            // post buffers, keep one slot empty\n    while ((ntu + 1) % N != ntc) { addr[ntu] = next_buf; next_buf += 0x800; status[ntu] = 0; ntu = (ntu + 1) % N; }\n    rdt = ntu;                                 // the doorbell: write the tail register\n    printf(\"refill: RDT = %d\\n\", rdt);\n}\nvoid device_rx(int n) {                        // a frame arrives from the wire\n    if (rdh == rdt) { printf(\"device: no buffer, %d-byte frame dropped\\n\", n); return; }\n    len[rdh] = n; status[rdh] = DD;            // data and length first, DD last\n    rdh = (rdh + 1) % N;\n}\nvoid clean(void) {                             // the NAPI poll\n    while (status[ntc] & DD) { printf(\"deliver %d bytes from desc %d (buf 0x%x)\\n\", len[ntc], ntc, addr[ntc]); status[ntc] = 0; ntc = (ntc + 1) % N; }\n}\n\nint main(void) {\n    refill();\n    device_rx(60); device_rx(1514);\n    clean(); refill();\n    device_rx(98); device_rx(64); device_rx(128); device_rx(70);\n    clean();\n    return 0;\n}\n", note: 'A MODEL: arrays are the descriptor fields, rdh/rdt stand for the device registers and ntc/ntu for the driver\'s indexes. Watch the first refill post 3 buffers (one slot stays empty), the clean loop stop at the first descriptor without DD, the second refill write RDT = 1, and the fourth frame of the burst get dropped because head has caught up with tail.' },
    internals: [
      "**Fill.** An e1000 legacy receive descriptor is 16 bytes: a 64-bit buffer address, a 16-bit length, a 16-bit checksum, an 8-bit status (bit 0 DD, bit 1 EOP = end of packet, E1000_RXD_STAT_DD and E1000_RXD_STAT_EOP in Linux 6.1), an 8-bit errors field and a 16-bit VLAN tag. Newer NICs use larger descriptors that the device overwrites with a write-back format (RSS hash, packet type, offload results).",
      "**Order.** Both sides write in a fixed order. The device writes the data and length first and DD last; the driver checks DD first and then, after dma_rmb(), reads the length and data. When refilling, the driver writes the descriptors first and the tail register last; Linux 6.1's e1000 puts `dma_wmb()` just before `writel(i, hw->hw_addr + rx_ring->rdt)`. Writing the tail once per batch instead of per buffer saves MMIO writes.",
      "**Drop.** Dropped frames are counted by the device (MPC, missed packets, on e1000) and reported by `ethtool -S` and `ip -s link`. Bigger rings (`ethtool -G <iface> rx 4096` on drivers that support it) absorb longer bursts; growing drop counters usually mean refill cannot keep up.",
    ],
    experiments: [
      'Example 1: the first `refill()` prints `RDT = 3`: slots 0, 1 and 2 get buffers 0x3000, 0x3800 and 0x4000, and slot 3 stays empty because `(3 + 1) % 4 == ntc` (0).',
      'Example 2: after the second refill RDT is 1, so the device owns slots 2, 3 and 0. The burst fills those three (98, 64 and 128 bytes); the 70-byte frame finds rdh == rdt and is dropped.',
      'Example 3: change N to 8. The first refill posts 7 buffers, and all four frames of the burst fit, so nothing is dropped: a larger ring absorbs a larger burst.',
    ],
    debug: {
      brief: 'After the second packet, the driver delivers four packets, including the old 60-byte one twice. Run the model.',
      code: "#include <stdio.h>\n\n// MODEL: an RX ring of 2 descriptors. The driver recycles a descriptor\n// but forgets to clear its DD bit.\n#define DD 1\n#define BUDGET 4                    // NAPI-style limit on work per poll\nint status[2];\nint length[2];\nint rdh = 0, ntc = 0;\n\nvoid device_rx(int len) { length[rdh] = len; status[rdh] = DD; rdh = (rdh + 1) % 2; }\n\nvoid clean(void) {\n    int work = 0;\n    while (work < BUDGET && (status[ntc] & DD)) {\n        printf(\"deliver %d bytes from desc %d\\n\", length[ntc], ntc);\n        ntc = (ntc + 1) % 2;            // bug: status of the old slot not cleared\n        work++;\n    }\n}\n\nint main(void) {\n    device_rx(60);\n    clean();\n    printf(\"-- one more packet --\\n\");\n    device_rx(1500);\n    clean();\n    return 0;\n}\n",
      hint: 'When the driver recycles a descriptor, what must it reset so that it does not look completed?',
      rootCause: 'clean() moves on without clearing the status of the slot it just processed. On the next lap the stale DD bit makes the driver believe the device filled the slot again, so it delivers old data (here until the NAPI budget stops it; without a budget it would loop forever).',
      fix: 'Clear the status (DD) of each descriptor when processing it: status[ntc] = 0; before ntc = (ntc + 1) % 2;. Real drivers write the whole descriptor fresh on refill.',
    },
    quiz: [
      { q: 'An RX ring has 8 descriptors, RDH = 3, RDT = 6. Which descriptors does the device own?', options: ['3, 4, 5', '3, 4, 5, 6', '6, 7, 0, 1, 2', 'All 8'], answer: 0, explain: 'The device owns [head, tail): 3, 4 and 5.' },
      { q: 'RDH == RDT on an RX ring. What does the device do with an incoming frame?', options: ['Drops it and counts a missed packet', 'Overwrites the oldest buffer', 'Waits for the CPU', 'Sends it back'], answer: 0, explain: 'Head == tail means the device has no free descriptors.' },
      { q: 'Why does the driver check DD in memory instead of reading RDH?', options: ['Reading a device register is a slow MMIO round trip; DD is in normal memory', 'RDH is write-only', 'DD is more accurate', 'RDH is only for TX'], answer: 0, explain: 'Hot paths avoid MMIO reads. The device writes status into RAM so the driver can check it cheaply.' },
      { q: 'Why does the device set DD after writing the data and length?', options: ['So that when the driver sees DD, the data before it is complete', 'DD is in a different BAR', 'To save power', 'It does not matter'], answer: 0, explain: 'DD is the handoff back to the driver; set last, it guarantees the rest is written.' },
    ],
    practical: { task: 'Which status bit does an e1000-style device set in a receive descriptor to say it has finished filling it? (two letters)', accept: ['dd', 'descriptor done'], hint: 'Descriptor D…', explain: 'DD, descriptor done (bit 0 of the status byte). EOP (bit 1) marks the last descriptor of a packet.' },
  }),

  L({
    id: 'm14-rings.3', title: 'Transmit queue',
    summary: 'On transmit, the driver fills descriptors and rings the tail doorbell. The device sends and marks them done, the driver frees the buffers, and the queue is stopped while the ring is full.',
    prerequisites: ['m14-rings.2'],
    intro: [
      "A **TX queue** (transmit queue) runs the ring the other way. When the network stack hands the driver a packet through ndo_start_xmit, the driver maps the packet DMA_TO_DEVICE, writes its address and length into the descriptor at **next_to_use**, and writes the new tail: the TX doorbell. On e1000 the head and tail registers are **TDH / TDT**. The device then fetches the descriptor and the packet by DMA and sends it on the wire.",
      "After sending, the device marks the descriptor done (on e1000 it writes DD when the driver asked for a status report with the RS command bit). Later, usually from the same NAPI poll that handles receive, the driver runs **TX completion**: it walks from **next_to_clean**, and for every descriptor with DD set it unmaps and frees the packet buffer. That is what makes slots free again.",
      "If the ring has no room for the next packet, the driver applies the brakes with **netif_stop_queue / netif_wake_queue**. `netif_stop_queue()` makes the stack stop calling ndo_start_xmit and hold packets back. When TX completion has freed enough slots, `netif_wake_queue()` lets transmission continue. One more rule: the descriptor writes must land before the doorbell, and a **dma_wmb()** barrier between them makes sure they do.",
    ],
    terms: [
      { term: 'TX queue', meaning: 'A transmit descriptor ring with its registers and interrupt.' },
      { term: 'TDH / TDT', meaning: 'e1000 transmit head and tail registers.' },
      { term: 'ndo_start_xmit', meaning: 'The driver function the network stack calls to send one packet.' },
      { term: 'TX completion', meaning: 'The driver freeing buffers of descriptors the device has marked done.' },
      { term: 'netif_stop_queue / netif_wake_queue', meaning: 'Tell the stack to stop sending to this queue, and to start again.' },
      { term: 'dma_wmb()', meaning: 'A barrier that orders the CPU\'s writes to coherent DMA memory, used before handing descriptors to the device.' },
    ],
    program: { code: "#include <stdio.h>\n\n#define N 4\n#define DD 1\nint len[N], status[N];\nint tdh = 0, tdt = 0;                          // device registers: head and tail\nint ntu = 0, ntc = 0, stopped = 0;             // driver state\n\nint unused(void) { return (ntc + N - ntu - 1) % N; }   // free slots, one kept empty\n\nvoid xmit(int n) {                             // ndo_start_xmit()\n    if (stopped) { printf(\"xmit %d: queue stopped, stack holds it\\n\", n); return; }\n    len[ntu] = n; status[ntu] = 0;             // fill the descriptor first\n    ntu = (ntu + 1) % N;\n    tdt = ntu;                                 // then ring the doorbell\n    printf(\"xmit %d bytes, TDT = %d\\n\", n, tdt);\n    if (unused() == 0) { stopped = 1; printf(\"ring full: stop queue\\n\"); }\n}\nvoid device_send(void) { while (tdh != tdt) { status[tdh] = DD; tdh = (tdh + 1) % N; } }\nvoid tx_clean(void) {                          // completion: free what was sent\n    while (ntc != ntu && (status[ntc] & DD)) { printf(\"free desc %d (%d bytes)\\n\", ntc, len[ntc]); status[ntc] = 0; ntc = (ntc + 1) % N; }\n    if (stopped && unused() > 0) { stopped = 0; printf(\"wake queue\\n\"); }\n}\n\nint main(void) {\n    xmit(100); xmit(200); xmit(300); xmit(400);\n    device_send();\n    tx_clean();\n    xmit(500);\n    return 0;\n}\n", note: 'A MODEL: ntu/ntc are the driver\'s indexes, tdh/tdt the device registers, and device_send() plays the NIC sending everything up to the tail. Watch the queue stop after three packets (one slot kept empty), the fourth packet wait, TX completion free three descriptors and wake the queue, and the next packet wrap to slot 3 (TDT = 0).' },
    internals: [
      "**Ring the doorbell.** The doorbell must come after the descriptor. In Linux 6.1 e1000 fills the TX descriptors, calls `dma_wmb()` (\"Force memory writes to complete before letting h/w know there are new descriptors to fetch\"), and then writes the tail with `writel(tx_ring->next_to_use, hw->hw_addr + tx_ring->tdt)`. Documentation/memory-barriers.txt adds that writel() itself is ordered after earlier writes to coherent memory, while the cheaper writel_relaxed() is not and then needs an explicit barrier. Lesson m14-barriers covers this in depth.",
      "**Reserve room.** A packet may need several descriptors (one per fragment of a scatter-gather packet), so drivers stop the queue when fewer than the largest possible packet's descriptors are free, not only when the ring is completely full. If ndo_start_xmit cannot take a packet it returns NETDEV_TX_BUSY, but a correct driver stops the queue early enough that this does not happen; normally it returns NETDEV_TX_OK.",
      "**Stop and wake safely.** TX completion and waking the queue run on another CPU than ndo_start_xmit, so the stop/wake decision needs care: e1000 stops the queue, issues a full memory barrier, and checks the free count again, in case completion freed slots in between.",
    ],
    experiments: [
      'Example 1: after `xmit(100); xmit(200); xmit(300);`, ntu is 3 and ntc is 0, so `unused()` is `(0 + 4 - 3 - 1) % 4 = 0` and the driver stops the queue. Like the RX ring, a 4-slot TX ring holds 3 packets.',
      'Example 2: `device_send()` sets DD on descriptors 0, 1 and 2 (everything from TDH up to TDT). `tx_clean()` frees them in order and, now that `unused()` is 3, wakes the queue.',
      'Example 3: `xmit(500)` uses slot 3 and sets TDT = `(3 + 1) % 4 = 0`: the tail wraps. The 400-byte packet the stack held back while the queue was stopped would be sent the same way once the queue is awake.',
    ],
    debug: {
      brief: 'A NIC sometimes sends a 0-byte frame instead of the packet. Run the model of the transmit path.',
      code: "#include <stdio.h>\n\n// MODEL: the device fetches a TX descriptor as soon as it sees the doorbell.\n// The driver rings the doorbell before it has filled the descriptor.\nint desc_len = 0;                       // descriptor in RAM (0 = not filled yet)\nint tdt = 0;\n\nvoid doorbell(int tail) {               // writel(tail, TDT): the device starts at once\n    tdt = tail;\n    printf(\"device fetches desc 0: len %d\\n\", desc_len);\n}\n\nint main(void) {\n    doorbell(1);                        // bug: doorbell first\n    desc_len = 1514;                    // descriptor written too late\n    printf(\"driver wrote len %d\\n\", desc_len);\n    return 0;\n}\n",
      hint: 'In which order does the driver write the descriptor and ring the doorbell?',
      rootCause: 'The driver rings the doorbell before writing the descriptor, so the device fetches it while it is still empty. On real hardware the same symptom also appears when the source order is right but nothing forces it: on a weakly ordered CPU the tail write can become visible before the descriptor writes unless there is a barrier between them (dma_wmb() before the doorbell, or an ordered writel() rather than writel_relaxed()).',
      fix: 'Write every descriptor field first, then dma_wmb(), then the tail register with writel(): desc_len = 1514; then doorbell(1);.',
    },
    quiz: [
      { q: 'What does the driver do in TX completion?', options: ['Frees the buffers of descriptors the device has marked done', 'Writes the tail register for new packets', 'Allocates the descriptor ring', 'Reads the packet from the wire'], answer: 0, explain: 'Completion walks from next_to_clean, and for each descriptor with DD set unmaps and frees the buffer, making the slot reusable.' },
      { q: 'The TX ring has no free slot for another packet. What should the driver do?', options: ['Call netif_stop_queue() so the stack holds packets back', 'Overwrite the oldest descriptor', 'Drop every new packet silently', 'Write the tail register again'], answer: 0, explain: 'Stopping the queue applies back-pressure; netif_wake_queue() restarts it after completion frees slots.' },
      { q: 'Which ordering must the driver keep when posting a TX descriptor?', options: ['Write the descriptor, barrier (dma_wmb), then write the tail doorbell', 'Write the tail doorbell, then the descriptor', 'Write the descriptor and doorbell in any order', 'Write the doorbell twice'], answer: 0, explain: 'The device acts on the doorbell; the descriptor must already be complete and visible.' },
      { q: 'In the program, what is TDT after `xmit(500)`?', options: ['0', '4', '3', '1'], answer: 0, explain: 'The packet goes into slot 3 and the tail wraps: (3 + 1) % 4 = 0.' },
    ],
    practical: { task: 'Name the kernel function a driver calls to tell the network stack to start sending to a stopped queue again.', accept: ['netif_wake_queue', 'netif_wake_queue()'], hint: 'The opposite of netif_stop_queue.', explain: 'netif_wake_queue(). TX completion calls it once enough descriptors are free.' },
  }),
];
