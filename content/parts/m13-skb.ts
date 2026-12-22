import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-skb split into 3 one-idea lessons: the four buffer positions, headroom, tailroom.
// Every program is a user-space MODEL (offsets into a static byte buffer) and runs in the simulator.
// Kernel facts were checked against Linux 7.0: include/linux/skbuff.h from the 7.0.0-43 headers on the
// course machine, net/core/skbuff.c at tag v7.0, and BTF from the running 7.0 kernel (struct sizes).
export const parts: Lesson[] = [
  L({
    id: 'm13-skb.1', title: 'Buffer boundaries',
    summary: 'An skb describes one packet: a metadata struct plus a separate data buffer. Four positions (head, data, tail, end) mark where the packet lies in that buffer.',
    prerequisites: ['m13-netsrc', 'm3-struct'],
    intro: [
      'Every packet inside the Linux kernel is described by a **struct sk_buff**, the "socket buffer", usually called an **skb**. It has two parts. The **struct itself** holds metadata: the device, the protocol, the length, where each header starts and much more. A separate **data buffer** holds the packet bytes, and the struct points into it.',
      'Four positions describe the buffer, like markers on a ruler. **head** is the start of the allocated buffer and never moves. **end** is the end of the usable area. **data** is the first byte of the packet as the current layer sees it, and **tail** is one past its last byte. For a packet stored in one piece, its length is **len = tail - data** (`skb->len`).',
      'The four positions cut the buffer into three zones: free space before the packet (head to data), the packet itself (data to tail) and free space after it (tail to end). **The three zones always add up to the buffer size.** The next two parts look at the free space in front and behind.',
    ],
    terms: [
      { term: 'struct sk_buff (skb)', meaning: 'The kernel\'s descriptor of one packet: metadata plus positions in a data buffer.' },
      { term: 'Data buffer', meaning: 'The separately allocated memory that holds the packet bytes.' },
      { term: 'head', meaning: 'Start of the data buffer. Never moves while the buffer exists.' },
      { term: 'data', meaning: 'First byte of the packet as the current layer sees it.' },
      { term: 'tail', meaning: 'One past the last packet byte.' },
      { term: 'end', meaning: 'One past the last usable byte of the buffer.' },
      { term: 'len', meaning: 'Number of packet bytes; tail - data when the whole packet is in the buffer.' },
    ],
    program: { code: "// A user-space MODEL of the data buffer of struct sk_buff. Not kernel code.\n// Every position is an offset from head (on 64-bit kernels tail and end are).\n#include <stdio.h>\n\nstatic unsigned char buf[64];                 // the data buffer\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nvoid show(const char *what, const struct sk_buff *skb) {\n    printf(\"%-14s head=%u data=%u tail=%u end=%u len=%u\\n\",\n           what, skb->head, skb->data, skb->tail, skb->end, skb->len);\n}\n\nint main(void) {\n    struct sk_buff skb = { 0, 16, 16, sizeof buf, 0 };   // empty: data == tail\n    show(\"empty packet\", &skb);\n    const char msg[] = \"hello\";\n    for (unsigned int i = 0; i < 5; i++) buf[skb.tail + i] = (unsigned char)msg[i];\n    skb.tail += 5;                            // one past the last packet byte\n    skb.len = skb.tail - skb.data;            // linear skb: len = tail - data\n    show(\"5 bytes added\", &skb);\n    printf(\"packet bytes %u..%u: %.5s\\n\", skb.data, skb.tail - 1, (const char *)buf + skb.data);\n    printf(\"before data %u + packet %u + after tail %u = %u\\n\",\n           skb.data - skb.head, skb.len, skb.end - skb.tail, skb.end);\n    return 0;\n}\n", note: 'A user-space MODEL, not kernel code: buf stands for the data buffer and the struct keeps only the four positions and len, all as offsets from head. Step the loop that writes "hello" at tail, then watch tail move from 16 to 21 and len become 5. The last line checks that the three zones add up to end, 64.' },
    internals: [
      '**The struct.** A cut-down view of the real struct (Linux 7.0, `include/linux/skbuff.h`; not runnable here, "…" marks omitted fields):\n```\nstruct sk_buff {\n\t…\n\tunsigned int\t\tlen,\n\t\t\t\tdata_len;\n\t…\n\tsk_buff_data_t\t\ttail;\n\tsk_buff_data_t\t\tend;\n\tunsigned char\t\t*head,\n\t\t\t\t*data;\n\tunsigned int\t\ttruesize;\n\t…\n};\n```\nOn the course machine (Linux 7.0, x86-64) BTF reports the whole struct as 232 bytes.',
      '**Offsets, not pointers.** On 64-bit kernels `tail` and `end` are not pointers. `skbuff.h` says `typedef unsigned int sk_buff_data_t;` when `NET_SKBUFF_DATA_USES_OFFSET` is set, which is the case on every 64-bit build. So they are **offsets from head**, while `head` and `data` are real pointers. Kernel code never adds them up by hand: it uses `skb_tail_pointer(skb)` (head + tail) and `skb_end_pointer(skb)` (head + end). The model stores all four as offsets, so it can print them without printing addresses.',
      '**Allocation.** Details (optional): `alloc_skb()` makes two allocations: the struct from its own slab cache (`skbuff_head_cache`), and the data buffer. Right after allocation `data == head` and `tail` is 0. The packet is empty, and all of the buffer lies after tail.',
    ],
    experiments: [
      'Example 1: head 0, data 64, tail 120, end 192. The packet is `120 - 64 = 56` bytes long. 64 bytes are free in front of it and `192 - 120 = 72` behind it: 64 + 56 + 72 = 192.',
      'Example 2: in the program, an empty packet has data == tail == 16. Writing 5 bytes at tail and adding 5 to tail gives tail 21, so len = 21 - 16 = 5. data did not move: adding bytes at the end changes only tail.',
      'Example 3: right after a 128-byte buffer is allocated, data = tail = 0 and end = 128. len is 0, nothing is free in front, and all 128 bytes lie between tail and end.',
    ],
    debug: {
      brief: 'The program writes the 4-byte payload "ping" but reports a 24-byte packet, and prints 20 zero bytes (shown as dots) after the payload.',
      code: "// MODEL of an sk_buff buffer: positions are offsets from head.\n#include <stdio.h>\n\nstatic unsigned char buf[64];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nint main(void) {\n    struct sk_buff skb = { 0, 20, 20, sizeof buf, 0 };\n    const char msg[] = \"ping\";\n    for (unsigned int i = 0; i < 4; i++) buf[skb.tail + i] = (unsigned char)msg[i];\n    skb.tail += 4;\n    skb.len = skb.tail - skb.head;            // \"length of the packet\"\n    printf(\"len %u: \", skb.len);\n    for (unsigned int i = 0; i < skb.len; i++)  // print len bytes from data ('.' = zero byte)\n        putchar(buf[skb.data + i] ? buf[skb.data + i] : '.');\n    printf(\"\\n\");\n    return 0;\n}\n",
      hint: 'Which two positions bound the packet?',
      rootCause: 'len is computed as tail - head (24) instead of tail - data (4). head is the start of the buffer, not of the packet: the 20 bytes between head and data are free space, not packet bytes. The print loop then reads 20 bytes past the payload.',
      fix: 'skb.len = skb.tail - skb.data;',
    },
    quiz: [
      { q: 'An skb has head at offset 0, data at 40, tail at 100 and end at 128. What is len?', options: ['60', '100', '40', '88'], answer: 0, explain: 'len = tail - data = 100 - 40 = 60.' },
      { q: 'Which of the four positions never moves while the buffer exists?', options: ['head', 'data', 'tail', 'len'], answer: 0, explain: 'head is the start of the allocated buffer. data and tail move as the packet grows and shrinks.' },
      { q: 'On x86-64 Linux, what is the type of skb->tail?', options: ['unsigned int, an offset from head', 'unsigned char *', 'size_t, a byte count', 'struct page *'], answer: 0, explain: 'sk_buff_data_t is unsigned int on 64-bit builds (NET_SKBUFF_DATA_USES_OFFSET). skb_tail_pointer() turns it into an address.' },
      { q: 'Where are the packet bytes stored?', options: ['In a separate data buffer that the struct points into', 'Inside struct sk_buff, after its last field', 'In the socket', 'In the device registers'], answer: 0, explain: 'The struct holds metadata; head and data point into a separately allocated buffer.' },
    ],
    practical: { task: 'An skb has data at offset 32 and tail at offset 90. What is skb->len?', accept: ['58', '58 bytes'], hint: 'len = tail - data.', explain: '90 - 32 = 58.' },
  }),

  L({
    id: 'm13-skb.2', title: 'Headroom',
    summary: 'Headroom is the free space between head and data. skb_reserve creates it on an empty buffer, so headers can be added in front later.',
    prerequisites: ['m13-skb.1'],
    intro: [
      '**Headroom** is the free space in front of the packet, from head to data. `skb_headroom(skb)` returns `data - head`.',
      'Why leave space in front? On transmit, the payload is written first. The headers of the lower layers (UDP, then IPv4, then Ethernet) are added **in front** of it later. If the space is already there, adding a header only means moving data back. Without it, the kernel would have to allocate a bigger buffer and copy the whole packet.',
      '`skb_reserve(skb, len)` creates headroom: it moves **both** data and tail forward by len. **Reserve only on an empty buffer**: right after allocation, before anything is written. A sender typically allocates room for payload plus headers and immediately reserves the header part.',
      'Drivers get headroom without asking. `netdev_alloc_skb()` reserves **NET_SKB_PAD** bytes, 64 on x86-64. Drivers that call `netdev_alloc_skb_ip_align()` also reserve **NET_IP_ALIGN** bytes (2 by default, 0 on x86), so the IPv4 header lands on a 4-byte boundary.',
    ],
    terms: [
      { term: 'Headroom', meaning: 'Free space between head and data, used later to add headers in front without copying.' },
      { term: '`skb_headroom()`', meaning: 'Returns data - head.' },
      { term: '`skb_reserve()`', meaning: 'Moves data and tail forward together on an empty skb, creating headroom.' },
      { term: 'NET_SKB_PAD', meaning: 'Headroom that netdev_alloc_skb() reserves for drivers: max(32, L1_CACHE_BYTES), 64 on x86-64.' },
      { term: 'NET_IP_ALIGN', meaning: 'Optional extra reserve so the IPv4 header lands on a 4-byte boundary: 2 by default, 0 on x86.' },
    ],
    program: { code: "// A user-space MODEL of headroom and skb_reserve. Not kernel code.\n// Helper bodies follow Linux 7.0 include/linux/skbuff.h; positions are offsets.\n#include <stdio.h>\n\n#define NET_SKB_PAD 64                        // max(32, L1_CACHE_BYTES) on x86-64\nstatic unsigned char buf[128];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nunsigned int skb_headroom(const struct sk_buff *skb) { return skb->data - skb->head; }\nvoid skb_reserve(struct sk_buff *skb, unsigned int len) { skb->data += len; skb->tail += len; }\n\nint main(void) {\n    struct sk_buff skb = { 0, 0, 0, sizeof buf, 0 };      // as alloc_skb leaves it\n    printf(\"after alloc:   data=%u tail=%u headroom=%u\\n\", skb.data, skb.tail, skb_headroom(&skb));\n    skb_reserve(&skb, NET_SKB_PAD);           // while the buffer is still empty\n    printf(\"after reserve: data=%u tail=%u headroom=%u\\n\", skb.data, skb.tail, skb_headroom(&skb));\n    const char msg[] = \"hello\";\n    for (unsigned int i = 0; i < 5; i++) buf[skb.tail + i] = (unsigned char)msg[i];\n    skb.tail += 5;\n    skb.len += 5;\n    printf(\"after payload: data=%u tail=%u headroom=%u\\n\", skb.data, skb.tail, skb_headroom(&skb));\n    printf(\"Ethernet+IPv4+UDP (42 bytes) fit in front: %s\\n\", skb_headroom(&skb) >= 42 ? \"yes\" : \"no\");\n    return 0;\n}\n", note: 'A user-space MODEL: skb_headroom and skb_reserve have the same bodies as the kernel\'s. Step skb_reserve and watch data and tail jump together from 0 to 64. Then the payload is written at tail: tail moves, data does not, so the headroom stays 64, enough for 42 bytes of headers.' },
    internals: [
      '**The helpers.** The kernel helpers (Linux 7.0, `include/linux/skbuff.h`; not runnable here):\n```\nstatic inline unsigned int skb_headroom(const struct sk_buff *skb)\n{\n\treturn skb->data - skb->head;\n}\n\nstatic inline void skb_reserve(struct sk_buff *skb, int len)\n{\n\tskb->data += len;\n\tskb->tail += len;\n}\n```\nThe comment above skb_reserve says it "is only allowed for an empty buffer", but nothing checks it.',
      '**Driver buffers.** Drivers allocate receive buffers with `netdev_alloc_skb()`. In Linux 7.0 `__netdev_alloc_skb()` adds `NET_SKB_PAD` to the requested length and ends with `skb_reserve(skb, NET_SKB_PAD)`. `NET_SKB_PAD` is `max(32, L1_CACHE_BYTES)`. With 64-byte cache lines (CONFIG_X86_L1_CACHE_SHIFT=6 on the course machine) that is 64.',
      '**IP alignment.** Details (optional): `NET_IP_ALIGN` defaults to 2 in skbuff.h. Reserving 2 more bytes puts the IPv4 header that follows a 14-byte Ethernet header on a 4-byte boundary. x86 overrides it to 0 in `arch/x86/include/asm/processor.h`, because the CPU handles unaligned loads well and unaligned DMA can be slow. Drivers call `netdev_alloc_skb_ip_align()`, which adds NET_IP_ALIGN to the reserve.',
    ],
    experiments: [
      'Example 1: allocate 128 bytes, then `skb_reserve(skb, 64)`: data = tail = 64, headroom 64, len still 0. Nothing was written. The reserve only moved two positions.',
      'Example 2: after the reserve, writing 5 bytes at tail gives tail 69 and len 5. data is still 64, so headroom is still 64. Appending never uses headroom.',
      'Example 3: a UDP sender over Ethernet will add 8 + 20 + 14 = 42 bytes of headers. Reserving 64 leaves room for them, with 22 bytes to spare. Reserving 32 would be too little.',
    ],
    debug: {
      brief: 'A sender writes its payload, then reserves headroom for the headers it will add later. The payload printed afterwards is empty. Step it and watch data and tail.',
      code: "// MODEL of an sk_buff buffer: reserving headroom too late.\n#include <stdio.h>\n\nstatic unsigned char buf[128];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nvoid skb_reserve(struct sk_buff *skb, unsigned int len) { skb->data += len; skb->tail += len; }\n\nint main(void) {\n    struct sk_buff skb = { 0, 0, 0, sizeof buf, 0 };\n    const char msg[] = \"hello\";\n    for (unsigned int i = 0; i < 5; i++) buf[skb.tail + i] = (unsigned char)msg[i];\n    skb.tail += 5;                            // payload first...\n    skb.len += 5;\n    skb_reserve(&skb, 64);                    // ...then \"make room for the headers\"\n    printf(\"len %u, headroom %u\\n\", skb.len, skb.data - skb.head);\n    printf(\"payload at data: \\\"%.5s\\\"\\n\", (const char *)buf + skb.data);\n    return 0;\n}\n",
      hint: 'What does skb_reserve move, and where do the five payload bytes sit afterwards?',
      rootCause: 'skb_reserve moves both data and tail forward by 64. The payload stays at offsets 0..4, now inside the headroom, while data points at offset 64. len is still 5, so the packet is 5 bytes of whatever lies at 64..68 (zeros here), and the real payload is lost.',
      fix: 'Reserve first, while the buffer is empty, then write the payload at tail.',
    },
    quiz: [
      { q: 'An empty skb gets skb_reserve(skb, 16), then 10 bytes are written at tail. What is the headroom?', options: ['16', '26', '10', '0'], answer: 0, explain: 'The reserve moved data to 16. Writing at tail moves only tail, so data - head is still 16.' },
      { q: 'What is NET_SKB_PAD on x86-64 Linux with 64-byte cache lines?', options: ['64', '32', '2', '14'], answer: 0, explain: 'NET_SKB_PAD is max(32, L1_CACHE_BYTES) = max(32, 64) = 64.' },
      { q: 'What is NET_IP_ALIGN on x86?', options: ['0', '2', '4', '64'], answer: 0, explain: 'The generic default is 2, but arch/x86/include/asm/processor.h defines it as 0.' },
      { q: 'Why must skb_reserve be called on an empty buffer?', options: ['It moves data and tail together, so bytes already written end up in the headroom', 'It frees the buffer if len is not 0', 'It zeroes the packet', 'It only works before the device is up'], answer: 0, explain: 'Moving both positions shifts the packet window away from the bytes already written. The kernel does not check; the packet is silently wrong.' },
    ],
    practical: { task: 'A sender will later add UDP (8), IPv4 (20) and Ethernet (14) headers in front of its payload. What is the smallest headroom it must reserve?', accept: ['42', '42 bytes'], hint: 'Every header added in front uses headroom.', explain: '8 + 20 + 14 = 42 bytes. Real code reserves more (for example LL_RESERVED_SPACE(dev)) to leave room for other link layers.' },
  }),

  L({
    id: 'm13-skb.3', title: 'Tailroom',
    summary: 'Tailroom is the free space between tail and end. Check it before writing more bytes after the packet.',
    prerequisites: ['m13-skb.2'],
    intro: [
      '**Tailroom** is the free space behind the packet, from tail to end. `skb_tailroom(skb)` returns `end - tail` for the packets in this lesson, where all the bytes are in the one buffer.',
      'Appending n bytes writes them at tail and moves tail forward by n, so it uses n bytes of tailroom. **Before appending n bytes, check that the tailroom is at least n.** Writing past end does not just run off the packet. Right at end the kernel keeps another structure, **skb_shared_info**, and the write would corrupt it.',
      'The three zones still add up: **headroom + len + tailroom = end - head**. Reserving headroom takes it from the tailroom, and every appended byte moves one byte from tailroom into the packet.',
    ],
    terms: [
      { term: 'Tailroom', meaning: 'Free space between tail and end, used to append bytes.' },
      { term: '`skb_tailroom()`', meaning: 'Returns end - tail for a packet held entirely in its buffer.' },
      { term: 'skb_shared_info', meaning: 'A struct the kernel stores at end, holding information shared by copies of the skb.' },
    ],
    program: { code: "// A user-space MODEL of tailroom. Not kernel code. skb_tailroom() follows\n// Linux 7.0 include/linux/skbuff.h for a linear skb: end - tail.\n#include <stdio.h>\n\nstatic unsigned char buf[64];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nunsigned int skb_tailroom(const struct sk_buff *skb) { return skb->end - skb->tail; }\n\nvoid append(struct sk_buff *skb, unsigned int n, unsigned char byte) {\n    if (skb_tailroom(skb) < n) {              // check BEFORE writing at the tail\n        printf(\"append %2u: refused, tailroom only %u\\n\", n, skb_tailroom(skb));\n        return;\n    }\n    for (unsigned int i = 0; i < n; i++) buf[skb->tail + i] = byte;\n    skb->tail += n;\n    skb->len += n;\n    printf(\"append %2u: tail=%u len=%u tailroom=%u\\n\", n, skb->tail, skb->len, skb_tailroom(skb));\n}\n\nint main(void) {\n    struct sk_buff skb = { 0, 16, 16, sizeof buf, 0 };   // 16 bytes of headroom reserved\n    printf(\"start:     tail=%u tailroom=%u\\n\", skb.tail, skb_tailroom(&skb));\n    append(&skb, 20, 'a');\n    append(&skb, 20, 'b');\n    append(&skb, 20, 'c');\n    printf(\"last byte of packet: %c\\n\", buf[skb.tail - 1]);\n    return 0;\n}\n", note: 'A user-space MODEL. append() checks the tailroom before it writes. Step the three calls: the first two fit and tailroom drops from 48 to 28 to 8; the third needs 20 bytes and is refused, so the packet still ends with the "b" bytes.' },
    internals: [
      '**The helper.** The kernel helper (Linux 7.0, `include/linux/skbuff.h`; not runnable here):\n```\nstatic inline int skb_tailroom(const struct sk_buff *skb)\n{\n\treturn skb_is_nonlinear(skb) ? 0 : skb->end - skb->tail;\n}\n```\nThe first test is for packets whose bytes do not all fit in this buffer (m13-nonlinear covers them). For every skb in this lesson it returns end - tail.',
      '**What sits at end.** `struct skb_shared_info` sits at `head + end`: `skb_shinfo(skb)` is defined as `skb_end_pointer(skb)` cast to that type. It is 320 bytes on the course machine\'s 7.0 kernel (BTF). That is why end is not the end of the allocation, and why writing past end damages the skb, not just the packet.',
      '**Rounding.** Details (optional): `__alloc_skb()` rounds the requested size up and asks the allocator how much it really returned, so `end` can be a little larger than the size you asked for. Tailroom is never smaller than what you requested minus your reserve and writes.',
    ],
    experiments: [
      'Example 1: end 192 and tail 120 give tailroom 72. Appending 72 bytes fits exactly; 73 does not.',
      'Example 2: a 256-byte buffer, `skb_reserve(skb, 80)`, then 100 bytes appended: tail = 180, tailroom = 256 - 180 = 76. The reserve took 80 bytes from the tailroom before anything was written.',
      'Example 3: in the program, the third append of 20 bytes finds tailroom 8 and is refused. Had it written anyway, tail would be 76, 12 bytes past end 64.',
    ],
    debug: {
      brief: 'A function checks whether 24 more bytes fit after a 30-byte packet and says yes, but the append would move tail past end.',
      code: "// MODEL of an sk_buff buffer: a wrong tailroom check.\n#include <stdio.h>\n\nstatic unsigned char buf[64];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nunsigned int room(const struct sk_buff *skb) { return skb->end - skb->data; }\n\nint main(void) {\n    struct sk_buff skb = { 0, 16, 46, sizeof buf, 30 };   // 30 bytes already in the packet\n    unsigned int n = 24;\n    printf(\"room for %u more bytes: %s\\n\", n, room(&skb) >= n ? \"yes\" : \"no\");\n    printf(\"tail after the append would be %u, end is %u\\n\", skb.tail + n, skb.end);\n    return 0;\n}\n",
      hint: 'Which zone does end - data measure?',
      rootCause: 'room() returns end - data = 48, which counts the 30 packet bytes as free. The free space after the packet is end - tail = 64 - 46 = 18, so 24 bytes do not fit: tail would become 70, past end 64.',
      fix: 'unsigned int room(const struct sk_buff *skb) { return skb->end - skb->tail; }',
    },
    quiz: [
      { q: 'An skb has tail at 120 and end at 192. What is the tailroom?', options: ['72', '120', '192', '0'], answer: 0, explain: 'tailroom = end - tail = 72.' },
      { q: 'A 256-byte buffer gets skb_reserve(skb, 80), then 100 bytes are appended. What is the tailroom?', options: ['76', '156', '176', '56'], answer: 0, explain: 'tail = 80 + 100 = 180; 256 - 180 = 76.' },
      { q: 'What does the kernel store at head + end?', options: ['struct skb_shared_info', 'struct sk_buff', 'The Ethernet header', 'Nothing: end is the end of the allocation'], answer: 0, explain: 'skb_shinfo(skb) is skb_end_pointer(skb) cast to struct skb_shared_info *.' },
      { q: 'headroom is 16, len is 30 and tailroom is 18. How big is the buffer (end - head)?', options: ['64', '48', '46', '34'], answer: 0, explain: 'The three zones add up: 16 + 30 + 18 = 64.' },
    ],
    practical: { task: 'An empty 128-byte skb gets skb_reserve(skb, 32), then 60 bytes are appended. How many bytes of tailroom are left?', accept: ['36', '36 bytes'], hint: 'tail starts at 32. Where is it after the append?', explain: 'tail = 32 + 60 = 92; 128 - 92 = 36.' },
  }),
];
