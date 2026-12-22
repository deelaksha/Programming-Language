import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-skbops split into 3 one-idea lessons: skb_push, skb_pull, skb_put.
// Every program is a user-space MODEL (offsets into a static byte buffer) and runs in the simulator.
// Kernel bodies were checked against Linux 7.0: include/linux/skbuff.h and include/linux/etherdevice.h from
// the 7.0.0-43 headers on the course machine, net/core/skbuff.c and net/ipv4/ip_input.c at tag v7.0.
export const parts: Lesson[] = [
  L({
    id: 'm13-skbops.1', title: 'Push',
    summary: 'skb_push adds a header in front of the packet by moving data back into the headroom. If the headroom is too small, the kernel stops with skb_under_panic.',
    prerequisites: ['m13-skb'],
    intro: [
      'On transmit a packet is built **from the inside out**, like a letter put into one envelope after another. The payload is written first, then each lower layer adds its own header **in front**. `skb_push(skb, n)` does that: it moves data back by n bytes, adds n to len, and returns the new data. The caller writes the n header bytes there.',
      '**A push uses headroom and nothing else.** tail does not move and the payload is not copied. TCP pushes its header (20 bytes or more), IPv4 pushes 20, the Ethernet layer pushes 14, and each writes only its own header.',
      'If n is larger than the headroom, data would move before head. The kernel checks for this and calls **skb_under_panic()**. It prints the skb\'s positions and calls **BUG()**: an assertion failure that kills the current kernel thread with an oops (and panics the machine if it is set to panic on oops). So enough headroom must be reserved, or made, before pushing. The inline variant `__skb_push()` does not check at all: it is only for callers that already know the headroom is there.',
    ],
    terms: [
      { term: '`skb_push(skb, n)`', meaning: 'Prepend n bytes: data -= n, len += n, returns the new data.' },
      { term: 'skb_under_panic', meaning: 'The kernel\'s reaction to a push that moves data before head: it prints the skb and calls BUG().' },
      { term: 'BUG()', meaning: 'A kernel assertion failure: an oops that kills the current thread and can panic the machine.' },
      { term: '`__skb_push()`', meaning: 'The unchecked inline variant, for callers that already know the headroom is there.' },
    ],
    program: { code: "// A user-space MODEL of skb_push. Not kernel code. Positions are offsets from head.\n// Linux 7.0 skb_push() moves data back, adds to len, and calls skb_under_panic()\n// (which BUG()s) if data went before head; the model checks first and returns NULL.\n#include <stdio.h>\n#include <string.h>\n\nstatic unsigned char buf[64];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nunsigned char *skb_push(struct sk_buff *skb, unsigned int len) {\n    if (len > skb->data - skb->head) {\n        printf(\"skb_under_panic: push %u, headroom %u\\n\", len, skb->data - skb->head);\n        return NULL;                          // the kernel would BUG() here\n    }\n    skb->data -= len;\n    skb->len += len;\n    return buf + skb->data;                   // write the new header here\n}\n\nvoid show(const char *what, const struct sk_buff *skb) {\n    printf(\"%-18s data=%2u tail=%u len=%2u headroom=%2u first byte 0x%02x\\n\", what,\n           skb->data, skb->tail, skb->len, skb->data - skb->head, buf[skb->data]);\n}\n\nint main(void) {\n    struct sk_buff skb = { 0, 44, 48, sizeof buf, 4 };   // payload \"ping\" at 44..47\n    memcpy(buf + 44, \"ping\", 4);\n    show(\"payload\", &skb);\n    memset(skb_push(&skb, 8), 0x08, 8);       // UDP header (0x08 marks its bytes)\n    show(\"skb_push(8)  UDP\", &skb);\n    memset(skb_push(&skb, 20), 0x45, 20);     // IPv4 header (first byte 0x45)\n    show(\"skb_push(20) IPv4\", &skb);\n    memset(skb_push(&skb, 14), 0xee, 14);     // Ethernet header\n    show(\"skb_push(14) Eth\", &skb);\n    if (skb_push(&skb, 4) == NULL) printf(\"a 4-byte VLAN tag does not fit\\n\");\n    return 0;\n}\n", note: 'A user-space MODEL: skb_push moves data and len like the kernel\'s, but it checks before moving and returns NULL where the kernel would BUG(). Step the three pushes: data walks back from 44 to 2 while tail stays 48, and each header\'s marker byte becomes the first byte. The last push needs 4 bytes with only 2 left and hits skb_under_panic.' },
    internals: [
      '**The function.** The kernel function (Linux 7.0, `net/core/skbuff.c`; not runnable here):\n```\nvoid *skb_push(struct sk_buff *skb, unsigned int len)\n{\n\tskb->data -= len;\n\tskb->len  += len;\n\tif (unlikely(skb->data < skb->head))\n\t\tskb_under_panic(skb, len, __builtin_return_address(0));\n\treturn skb->data;\n}\n```\n`skb_under_panic()` goes to `skb_panic()`, which prints len, put, head, data, tail, end and the device name with `pr_emerg()` and then calls `BUG()`.',
      '**Check order.** The kernel moves data first and then compares it with head. The model compares first, because in C moving a pointer before the start of its array is undefined behaviour. The kernel relies on a flat address space, where the subtract-then-compare idiom works. Both catch the same mistake.',
      '**Who pushes.** On transmit, `__tcp_transmit_skb()` pushes the TCP header, `__ip_queue_xmit()` pushes the IPv4 header, and `eth_header()` (net/ethernet/eth.c) starts with `skb_push(skb, ETH_HLEN)` for the 14-byte Ethernet header. A layer that may need more headroom than was reserved (a tunnel, a VLAN tag) first calls `skb_cow_head(skb, needed)`, which reallocates the head with more room when necessary.',
    ],
    experiments: [
      'Example 1: data 48, tail 60, len 12. After `skb_push(skb, 20)`: data 28, tail 60, len 32. Only data and len change.',
      'Example 2: headroom 48, then pushes of 8, 20 and 14: 48 - 8 - 20 - 14 = 6 bytes of headroom left. A 4-byte push still fits. An 8-byte push would panic.',
      'Example 3: in the program, the payload starts at 44. After 42 bytes of headers are pushed, data is 2 and the first byte is 0xee, the Ethernet marker. Pushing 4 more needs headroom 4 but finds 2, so the model prints skb_under_panic.',
    ],
    debug: {
      brief: 'A transmit function reserves room "for the link-layer header" and then pushes UDP, IPv4 and Ethernet headers. It stops after the UDP header with skb_under_panic (in the kernel this would be a BUG()).',
      code: "// MODEL: a transmit function builds a UDP packet in an sk_buff (offsets from head).\n#include <stdio.h>\n#include <string.h>\n\n#define ETH_HLEN 14\n#define IP_HLEN  20\n#define UDP_HLEN 8\n\nstatic unsigned char buf[128];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nunsigned char *skb_push(struct sk_buff *skb, unsigned int len) {\n    if (len > skb->data - skb->head) {\n        printf(\"skb_under_panic: push %u, headroom %u\\n\", len, skb->data - skb->head);\n        return NULL;                          // the kernel would BUG() here\n    }\n    skb->data -= len; skb->len += len;\n    return buf + skb->data;\n}\nvoid skb_reserve(struct sk_buff *skb, unsigned int len) { skb->data += len; skb->tail += len; }\n\nint main(void) {\n    struct sk_buff skb = { 0, 0, 0, sizeof buf, 0 };\n    skb_reserve(&skb, ETH_HLEN);              // \"leave room for the link-layer header\"\n    memcpy(buf + skb.tail, \"hello\", 5); skb.tail += 5; skb.len += 5;\n    unsigned int hdr[3] = { UDP_HLEN, IP_HLEN, ETH_HLEN };\n    for (int i = 0; i < 3; i++) {\n        unsigned char *p = skb_push(&skb, hdr[i]);\n        if (p == NULL) return 0;              // stands in for the kernel's BUG()\n        memset(p, 0, hdr[i]);\n        printf(\"pushed %u, len %u\\n\", hdr[i], skb.len);\n    }\n    return 0;\n}\n",
      hint: 'Add up every header that will be pushed. How much headroom was reserved?',
      rootCause: 'Only ETH_HLEN (14) bytes were reserved, but 8 + 20 + 14 = 42 bytes are pushed. After the UDP push only 6 bytes of headroom remain, so the IPv4 push of 20 hits skb_under_panic.',
      fix: 'Reserve room for every header: skb_reserve(&skb, ETH_HLEN + IP_HLEN + UDP_HLEN); in the kernel, use LL_RESERVED_SPACE(dev) plus the header sizes, or call skb_cow_head() before a push whose room is not guaranteed.',
    },
    quiz: [
      { q: 'An skb has data at 48, tail at 60 and len 12. After skb_push(skb, 20), what are data, tail and len?', options: ['28, 60, 32', '68, 60, 32', '28, 40, 12', '48, 80, 32'], answer: 0, explain: 'push moves data back by 20 and adds 20 to len. tail does not move.' },
      { q: 'What does skb_push(skb, 8) return?', options: ['The new data: where the 8 header bytes must be written', 'The old data', 'The new tail', 'The remaining headroom'], answer: 0, explain: 'It returns skb->data after the move, which is the start of the new header.' },
      { q: 'The headroom is 10 bytes and code calls skb_push(skb, 14). What happens in Linux 7.0?', options: ['skb_under_panic: the kernel prints the skb and calls BUG()', 'skb_push returns NULL', 'The buffer is reallocated with more headroom', 'The header is truncated to 10 bytes'], answer: 0, explain: 'skb_push does not grow the buffer; data < head triggers skb_under_panic. skb_cow_head() must be called first if more room may be needed.' },
      { q: 'In what order are the headers of a TCP segment over Ethernet pushed on transmit?', options: ['TCP, then IPv4, then Ethernet', 'Ethernet, then IPv4, then TCP', 'IPv4, then TCP, then Ethernet', 'All three in one push'], answer: 0, explain: 'The packet is built from the inside out: each lower layer adds its header in front of what the upper layer built.' },
    ],
    practical: { task: 'A buffer has 48 bytes of headroom. An 8-byte transport header, an IPv4 header (20) and an Ethernet header (14) are pushed. How many bytes of headroom are left?', accept: ['6', '6 bytes'], hint: 'Each push uses headroom equal to its length.', explain: '48 - 8 - 20 - 14 = 6.' },
  }),

  L({
    id: 'm13-skbops.2', title: 'Pull',
    summary: 'skb_pull strips a header off the front by moving data forward. It returns NULL if asked to pull more than len, and the stripped bytes stay in the headroom.',
    prerequisites: ['m13-skbops.1'],
    intro: [
      'Receive works **from the outside in**: each layer opens one envelope. The driver puts the whole frame in the buffer. Each layer reads its own header at data and then strips it with `skb_pull(skb, n)`, which moves data forward by n, subtracts n from len, and returns the new data. The next layer then finds its own header at data. The first pull is done by **eth_type_trans()**, which a driver calls to take off the 14-byte Ethernet header.',
      '**A pull erases nothing.** The stripped bytes stay where they were; they are now part of the headroom. That is why the kernel can still find an old header after it was pulled: the skb keeps the offset where each header starts, for example `skb->mac_header` for the Ethernet header.',
      'If n is larger than len, `skb_pull` refuses: it returns **NULL** and leaves the skb unchanged. Unlike push, it does not panic, so callers check the return value. The inline `__skb_pull()` skips that check, for callers that already checked len.',
    ],
    terms: [
      { term: '`skb_pull(skb, n)`', meaning: 'Strip n bytes from the front: data += n, len -= n, returns the new data; NULL if n > len.' },
      { term: '`__skb_pull()`', meaning: 'The unchecked inline variant, for callers that already checked len.' },
      { term: '`skb->mac_header`', meaning: 'The offset from head where the Ethernet header starts; it survives pulls.' },
      { term: '`eth_type_trans()`', meaning: 'Driver helper that reads the Ethernet header, sets skb->protocol and pulls the 14 bytes.' },
    ],
    program: { code: "// A user-space MODEL of skb_pull. Not kernel code. Positions are offsets from head.\n// Linux 7.0: skb_pull() returns NULL if len > skb->len, else moves data forward.\n#include <stdio.h>\n#include <string.h>\n\nstatic unsigned char buf[64];\nstruct sk_buff { unsigned int head, data, tail, end, len, mac_header; };\n\nunsigned char *skb_pull(struct sk_buff *skb, unsigned int len) {\n    if (len > skb->len) return NULL;          // refused: the skb is not changed\n    skb->len -= len;\n    skb->data += len;\n    return buf + skb->data;\n}\n\nvoid show(const char *what, const struct sk_buff *skb) {\n    printf(\"%-18s data=%2u len=%2u headroom=%2u first byte 0x%02x\\n\", what,\n           skb->data, skb->len, skb->data - skb->head, buf[skb->data]);\n}\n\nint main(void) {\n    // a received frame at offset 16: Ethernet 14 (0xee), IPv4 20 (0x45), UDP 8 (0x08), \"ping\"\n    memset(buf + 16, 0xee, 14); memset(buf + 30, 0x45, 20); memset(buf + 50, 0x08, 8);\n    memcpy(buf + 58, \"ping\", 4);\n    struct sk_buff skb = { 0, 16, 62, sizeof buf, 46, 16 };\n    show(\"as received\", &skb);\n    skb_pull(&skb, 14); show(\"skb_pull(14) Eth\", &skb);\n    skb_pull(&skb, 20); show(\"skb_pull(20) IPv4\", &skb);\n    skb_pull(&skb, 8);  show(\"skb_pull(8)  UDP\", &skb);\n    printf(\"payload: %.4s; mac_header=%u still finds 0x%02x\\n\",\n           (const char *)buf + skb.data, skb.mac_header, buf[skb.mac_header]);\n    if (skb_pull(&skb, 100) == NULL) printf(\"skb_pull(100) returned NULL, len still %u\\n\", skb.len);\n    return 0;\n}\n", note: 'A user-space MODEL of skb_pull with the kernel\'s len check. Step the three pulls: data walks forward from 16 to 58, len drops from 46 to 4 and the first byte changes from the Ethernet marker 0xee to 0x45 (IPv4), 0x08 (UDP) and finally the payload. mac_header still finds 0xee in the headroom. The last pull asks for 100 bytes and gets NULL.' },
    internals: [
      '**The function.** The kernel code (Linux 7.0; skb_pull in `net/core/skbuff.c` is a one-line wrapper around this inline from `include/linux/skbuff.h`, not runnable here):\n```\nstatic inline void *skb_pull_inline(struct sk_buff *skb, unsigned int len)\n{\n\treturn unlikely(len > skb->len) ? NULL : __skb_pull(skb, len);\n}\n```\n`__skb_pull()` subtracts len from skb->len and returns `skb->data += len`; it calls BUG() only if len drops below data_len, which is about packets whose bytes do not all sit in the buffer (m13-nonlinear).',
      '**Who pulls.** `eth_type_trans()` (net/ethernet/eth.c) calls `eth_skb_pull_mac()`, which does `skb_pull_inline(skb, ETH_HLEN)`. So data points at the IP header when the driver hands the skb up. The IPv4 layer pulls its header in `ip_local_deliver_finish()` before handing the packet to TCP or UDP.',
      '**Undo.** The kernel comment on skb_pull adds: "Once the data has been pulled future pushes will overwrite the old data." A push after a pull puts the window back over the same bytes. This is how a layer "un-strips" a header.',
    ],
    experiments: [
      'Example 1: data 16, len 46. After `skb_pull(skb, 14)`: data 30, len 32, headroom 30. The 14 Ethernet bytes at 16..29 are untouched, now inside the headroom.',
      'Example 2: len is 12 and code calls `skb_pull(skb, 20)`. It returns NULL; data and len stay as they were.',
      'Example 3: after the Ethernet pull, the EtherType is no longer at data + 12: that is inside the IPv4 header now. It is still at mac_header + 12, because mac_header records where the Ethernet header started.',
    ],
    debug: {
      brief: 'A receive function pulls the Ethernet header and then checks the EtherType. Every IPv4 frame is dropped with "EtherType 0x0000".',
      code: "// MODEL: a receive function reads the EtherType after pulling the Ethernet header.\n#include <stdio.h>\n#include <string.h>\n\nstatic unsigned char buf[64];\nstruct sk_buff { unsigned int head, data, tail, end, len, mac_header; };\n\nunsigned char *skb_pull(struct sk_buff *skb, unsigned int len) {\n    if (len > skb->len) return NULL;\n    skb->len -= len; skb->data += len;\n    return buf + skb->data;\n}\n\nint main(void) {\n    unsigned char frame[34] = { 2,0,0,0,0,2, 2,0,0,0,0,1, 0x08,0x00,   // dst, src, EtherType IPv4\n                                0x45,0x00,0x00,0x14 };                 // start of the IPv4 header\n    memcpy(buf + 16, frame, sizeof frame);\n    struct sk_buff skb = { 0, 16, 50, sizeof buf, 34, 16 };\n    skb_pull(&skb, 14);                       // what eth_type_trans() does\n    unsigned int type = (unsigned int)(buf[skb.data + 12] << 8 | buf[skb.data + 13]);\n    printf(\"EtherType 0x%04x: %s\\n\", type, type == 0x0800 ? \"IPv4\" : \"unknown, dropped\");\n    return 0;\n}\n",
      hint: 'Where does data point after the pull?',
      rootCause: 'After skb_pull(&skb, 14), data points at the IPv4 header (offset 30). buf[skb.data + 12] and buf[skb.data + 13] are bytes 12 and 13 of the IPv4 header (zeros here), not the EtherType. Offsets relative to data change with every pull.',
      fix: 'Read the EtherType before pulling, or through the saved header offset: buf[skb.mac_header + 12] and buf[skb.mac_header + 13]. eth_type_trans() reads the header first and pulls last.',
    },
    quiz: [
      { q: 'skb->len is 12 and code calls skb_pull(skb, 20). What happens?', options: ['It returns NULL and the skb is unchanged', 'skb_under_panic', 'len wraps around to a huge number', 'data moves past tail'], answer: 0, explain: 'skb_pull checks len > skb->len and returns NULL without touching the skb.' },
      { q: 'An skb has data at 16 and len 46. After skb_pull(skb, 14), what are data and len?', options: ['30 and 32', '2 and 60', '30 and 46', '16 and 32'], answer: 0, explain: 'data moves forward by 14 and len drops by 14. tail does not move.' },
      { q: 'After the receive path pulled the 14-byte Ethernet header, where are those 14 bytes?', options: ['Still in the buffer, now part of the headroom', 'Freed', 'Overwritten with zeros', 'Moved after tail'], answer: 0, explain: 'A pull moves data only. skb->mac_header still records where they start.' },
      { q: 'Which function pulls the Ethernet header on receive?', options: ['eth_type_trans()', 'eth_header()', 'skb_reserve()', 'skb_put()'], answer: 0, explain: 'eth_type_trans() sets skb->protocol from the header and pulls ETH_HLEN bytes. eth_header() pushes the header on transmit.' },
    ],
    practical: { task: 'A received frame is 60 bytes long (len 60). The Ethernet header (14) and the IPv4 header (20) are pulled. What is len now?', accept: ['26', '26 bytes'], hint: 'Each pull subtracts its length from len.', explain: '60 - 14 - 20 = 26.' },
  }),

  L({
    id: 'm13-skbops.3', title: 'Append',
    summary: 'skb_put appends bytes at the tail. It returns the old tail for the caller to write into, and panics with skb_over_panic if tail would pass end.',
    prerequisites: ['m13-skbops.2'],
    intro: [
      '`skb_put(skb, n)` grows the packet at the end. It remembers the old tail, moves tail and len forward by n, and returns the **old** tail: the place where the caller must write the n new bytes. The usual pattern is `memcpy(skb_put(skb, n), src, n)`. The kernel also has `skb_put_data(skb, src, n)`, which does exactly that.',
      'A put uses tailroom. If tail would move past end, the kernel calls **skb_over_panic()**, which, like skb_under_panic, prints the skb and calls BUG(). **Check the tailroom first, or allocate enough room up front.**',
      'The opposite of a put is a trim. `skb_trim(skb, len)` shortens the packet to len bytes by moving tail back, for example to drop Ethernet padding.',
    ],
    terms: [
      { term: '`skb_put(skb, n)`', meaning: 'Append n bytes: returns the old tail, then tail += n, len += n.' },
      { term: 'skb_over_panic', meaning: 'The kernel\'s reaction to a put that moves tail past end: it prints the skb and calls BUG().' },
      { term: '`skb_put_data()`', meaning: 'skb_put plus a memcpy of the new bytes.' },
      { term: '`skb_trim(skb, len)`', meaning: 'Shorten the packet to len bytes by moving tail back.' },
    ],
    program: { code: "// A user-space MODEL of skb_put. Not kernel code. Positions are offsets from head.\n// Linux 7.0 skb_put() returns the OLD tail, then adds len to tail and len, and\n// calls skb_over_panic() (which BUG()s) if tail passed end; the model checks first.\n#include <stdio.h>\n#include <string.h>\n\nstatic unsigned char buf[32];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nunsigned char *skb_put(struct sk_buff *skb, unsigned int len) {\n    if (len > skb->end - skb->tail) {\n        printf(\"skb_over_panic: put %u, tailroom %u\\n\", len, skb->end - skb->tail);\n        return NULL;                          // the kernel would BUG() here\n    }\n    unsigned char *old_tail = buf + skb->tail;\n    skb->tail += len;\n    skb->len += len;\n    return old_tail;                          // write the new bytes here\n}\n\nint main(void) {\n    struct sk_buff skb = { 0, 8, 8, sizeof buf, 0 };     // 8 bytes of headroom reserved\n    memcpy(skb_put(&skb, 4), \"ping\", 4);\n    printf(\"put 4:  data=%u tail=%2u len=%2u\\n\", skb.data, skb.tail, skb.len);\n    memcpy(skb_put(&skb, 6), \"-reply\", 6);\n    printf(\"put 6:  data=%u tail=%2u len=%2u\\n\", skb.data, skb.tail, skb.len);\n    printf(\"packet: %.10s\\n\", (const char *)buf + skb.data);\n    if (skb_put(&skb, 20) == NULL) printf(\"20 more bytes do not fit\\n\");\n    return 0;\n}\n", note: 'A user-space MODEL of skb_put with the kernel\'s tail check (done before moving, returning NULL where the kernel would BUG()). Step the two puts: each returns the old tail, memcpy writes there, and tail moves from 8 to 12 to 18. The last put needs 20 bytes with only 14 left and hits skb_over_panic.' },
    internals: [
      '**The function.** The kernel function (Linux 7.0, `net/core/skbuff.c`; not runnable here):\n```\nvoid *skb_put(struct sk_buff *skb, unsigned int len)\n{\n\tvoid *tmp = skb_tail_pointer(skb);\n\tSKB_LINEAR_ASSERT(skb);\n\tskb->tail += len;\n\tskb->len  += len;\n\tif (unlikely(skb->tail > skb->end))\n\t\tskb_over_panic(skb, len, __builtin_return_address(0));\n\treturn tmp;\n}\n```\n`tmp` is taken before tail moves, which is why the old tail is returned.',
      '**Linear only.** `SKB_LINEAR_ASSERT(skb)` is `BUG_ON(skb_is_nonlinear(skb))`: a put is only allowed when all the packet bytes are in this buffer. m13-nonlinear explains the other case.',
      '**Who puts.** Of the three helpers, put is the one drivers use on receive. A driver that copies a frame into a fresh skb calls `skb_put()` (or `skb_put_data()`) for the frame length, then `eth_type_trans()` to pull the Ethernet header. Senders use it for the payload before pushing headers.',
    ],
    experiments: [
      'Example 1: tail 8, len 0. `skb_put(skb, 4)` returns offset 8 and leaves tail 12, len 4. "ping" is copied to offsets 8..11.',
      'Example 2: tail 18, end 32: tailroom 14. `skb_put(skb, 14)` fits exactly (tail becomes 32 == end). `skb_put(skb, 15)` would hit skb_over_panic.',
      'Example 3: a 60-byte frame whose real content is 42 bytes ends with 18 bytes of padding. `skb_trim(skb, 42)` moves tail back by 18 and sets len to 42. The padding bytes stay in the buffer as tailroom.',
    ],
    debug: {
      brief: 'The program appends "ping" and then a 2-byte trailer "OK", but the packet shows "ping" followed by two zero bytes (dots), and the "OK" is nowhere in it.',
      code: "// MODEL: appending a trailer with skb_put (offsets from head).\n#include <stdio.h>\n#include <string.h>\n\nstatic unsigned char buf[32];\nstruct sk_buff { unsigned int head, data, tail, end, len; };\n\nunsigned char *skb_put(struct sk_buff *skb, unsigned int len) {\n    unsigned char *old_tail = buf + skb->tail;\n    skb->tail += len; skb->len += len;\n    return old_tail;\n}\n\nint main(void) {\n    struct sk_buff skb = { 0, 8, 8, sizeof buf, 0 };\n    memcpy(skb_put(&skb, 4), \"ping\", 4);\n    skb_put(&skb, 2);\n    memcpy(buf + skb.tail, \"OK\", 2);          // write the 2-byte trailer\n    printf(\"len %u: \", skb.len);\n    for (unsigned int i = 0; i < skb.len; i++)\n        putchar(buf[skb.data + i] ? buf[skb.data + i] : '.');\n    printf(\"\\n\");\n    return 0;\n}\n",
      hint: 'skb_put has already moved tail. Where does memcpy write?',
      rootCause: 'skb_put(&skb, 2) moves tail from 12 to 14 and returns 12, but the code ignores the return value and writes at the new tail (14), outside the packet. Offsets 12 and 13, which are part of the packet, stay zero.',
      fix: 'Write where skb_put says: memcpy(skb_put(&skb, 2), "OK", 2);',
    },
    quiz: [
      { q: 'What does skb_put(skb, 8) return?', options: ['The old tail: where the 8 new bytes must be written', 'The new tail', 'The new data', 'The number of bytes added'], answer: 0, explain: 'skb_put saves skb_tail_pointer(skb) before moving tail and returns it.' },
      { q: 'An skb has data 8, tail 12 and len 4. After skb_put(skb, 6), what are tail and len?', options: ['18 and 10', '12 and 10', '18 and 4', '14 and 6'], answer: 0, explain: 'Both tail and len grow by 6; data does not move.' },
      { q: 'tail is 30 and end is 32. What happens on skb_put(skb, 4) in Linux 7.0?', options: ['skb_over_panic: the kernel prints the skb and calls BUG()', 'It returns NULL', 'It appends 2 bytes and stops', 'The buffer is reallocated'], answer: 0, explain: 'tail becomes 34 > end, so skb_put calls skb_over_panic, which ends in BUG().' },
      { q: 'What does skb_trim(skb, 42) do to a 60-byte linear packet?', options: ['Moves tail back so len is 42', 'Removes 42 bytes from the front', 'Pads the packet to 42 bytes', 'Moves data forward by 18'], answer: 0, explain: 'Trim cuts at the tail end; pulling is what removes bytes from the front.' },
    ],
    practical: { task: 'An skb has tail at offset 18 and end at offset 32. What is the largest n for which skb_put(skb, n) does not panic?', accept: ['14', '14 bytes'], hint: 'The put panics only if the new tail is greater than end.', explain: '32 - 18 = 14: tail may become equal to end, but not larger.' },
  }),
];
