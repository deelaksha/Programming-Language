import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 13, status: 'ready' });

// m13-nonlinear split into 3 one-idea lessons: page fragments, frag_list, pskb_may_pull.
// Every program is a user-space MODEL (static arrays standing for the head buffer and pages) and runs in the
// simulator. Kernel facts were checked against Linux 7.0: include/linux/skbuff.h from the 7.0.0-43 headers on
// the course machine, and net/core/skbuff.c, net/core/gro.c, net/ipv4/inet_fragment.c, net/ipv4/ip_input.c at
// tag v7.0.
export const parts: Lesson[] = [
  L({
    id: 'm13-nonlinear.1', title: 'Page fragment',
    summary: 'A nonlinear skb keeps only the first bytes in its buffer and the rest in page fragments; len counts all bytes, data_len the bytes outside the buffer, and skb_headlen the rest.',
    prerequisites: ['m13-skbops'],
    intro: [
      'So far the whole packet sat between data and tail in one buffer: a **linear** skb. That is wasteful for big packets. A 64 KB send would need 64 KB of contiguous memory, which is slow to find and can fail; a NIC that receives into 4 KB pages would have to copy each page into one big buffer. So an skb may keep part of its bytes **outside** its buffer, in **page fragments**.',
      'The fragments are listed in **struct skb_shared_info**, the struct at end. Its `frags[]` array holds up to `MAX_SKB_FRAGS` entries, and `nr_frags` says how many are used. Each entry (`skb_frag_t`) names a page, an offset in that page and a length. The packet is: the bytes in the buffer first, then frag 0, then frag 1, and so on.',
      'Two lengths describe the shape. `skb->len` counts **all** the packet bytes. `skb->data_len` counts the bytes **outside** the buffer. The bytes in the buffer, the **linear part**, number `skb_headlen(skb) = len - data_len`. An skb with data_len != 0 is **nonlinear**. Only the linear part can be reached through skb->data.',
    ],
    terms: [
      { term: 'Linear skb', meaning: 'All packet bytes are between data and tail in the buffer (data_len == 0).' },
      { term: 'Nonlinear skb', meaning: 'Some packet bytes live outside the buffer (data_len > 0).' },
      { term: 'Page fragment (skb_frag_t)', meaning: 'A page, an offset and a length naming part of a memory page that holds packet bytes.' },
      { term: '`nr_frags`', meaning: 'Number of used entries in skb_shinfo(skb)->frags[].' },
      { term: 'MAX_SKB_FRAGS', meaning: 'Capacity of frags[]: CONFIG_MAX_SKB_FRAGS, 17 by default.' },
      { term: '`data_len`', meaning: 'Bytes of the packet outside the linear part.' },
      { term: '`skb_headlen()`', meaning: 'len - data_len: the bytes reachable through skb->data.' },
    ],
    program: { code: "// A user-space MODEL of a nonlinear sk_buff with page fragments. Not kernel code.\n// Names follow Linux 7.0: len, data_len, skb_headlen(), nr_frags, frags[] = {page, offset, len}.\n#include <stdio.h>\n\nstatic unsigned char head[16], page0[32], page1[32];\nstruct frag { unsigned char *page; unsigned int offset, size; };\nstruct sk_buff { unsigned int len, data_len, nr_frags; unsigned char *data; struct frag frags[2]; };\n\nunsigned int skb_headlen(const struct sk_buff *skb) { return skb->len - skb->data_len; }\n\nunsigned int byte_at(const struct sk_buff *skb, unsigned int off) {   // linear part, then frags\n    if (off < skb_headlen(skb)) return skb->data[off];\n    off -= skb_headlen(skb);\n    for (unsigned int f = 0; f < skb->nr_frags; f++) {\n        if (off < skb->frags[f].size) return skb->frags[f].page[skb->frags[f].offset + off];\n        off -= skb->frags[f].size;\n    }\n    return 0;\n}\n\nint main(void) {\n    for (unsigned int i = 0; i < 50; i++) {   // packet byte i holds the value i\n        if (i < 10) head[i] = (unsigned char)i;              // 10 bytes in the linear part\n        else if (i < 34) page0[i - 10] = (unsigned char)i;   // 24 bytes at page0 offset 0\n        else page1[4 + i - 34] = (unsigned char)i;           // 16 bytes at page1 offset 4\n    }\n    struct sk_buff skb = { 50, 40, 2, head, { { page0, 0, 24 }, { page1, 4, 16 } } };\n    printf(\"len=%u data_len=%u headlen=%u nonlinear=%s\\n\", skb.len, skb.data_len,\n           skb_headlen(&skb), skb.data_len ? \"yes\" : \"no\");\n    for (unsigned int f = 0; f < skb.nr_frags; f++)\n        printf(\"frag %u: offset %u, %u bytes\\n\", f, skb.frags[f].offset, skb.frags[f].size);\n    printf(\"packet bytes 5, 20, 49: %u %u %u\\n\", byte_at(&skb, 5), byte_at(&skb, 20), byte_at(&skb, 49));\n    return 0;\n}\n", note: 'A user-space MODEL: head stands for the linear part, page0 and page1 for two pages; every packet byte holds its own position number. Step byte_at() for offset 20: it is past the 10 linear bytes, so it subtracts 10 and finds byte 10 of frag 0. len is 50 while only 10 bytes are linear.' },
    internals: [
      'The real types (Linux 7.0, `include/linux/skbuff.h`; not runnable here, "…" marks omitted fields):\n```\ntypedef struct skb_frag {\n\tnetmem_ref netmem;\n\tunsigned int len;\n\tunsigned int offset;\n} skb_frag_t;\n\nstruct skb_shared_info {\n\t…\n\t__u8\t\tnr_frags;\n\t…\n\tstruct sk_buff\t*frag_list;\n\t…\n\t/* must be last field, see pskb_expand_head() */\n\tskb_frag_t\tfrags[MAX_SKB_FRAGS];\n};\n```\n`netmem_ref` is 7.0\'s reference to a page (or other network memory); `skb_shinfo(skb)` is `skb_end_pointer(skb)` cast to `struct skb_shared_info *`.',
      '`skb_is_nonlinear()` is just `return skb->data_len;` and `skb_headlen()` is `return skb->len - skb->data_len;`. `skb_tailroom()` returns 0 when the skb is nonlinear, and `skb_put()` starts with `SKB_LINEAR_ASSERT(skb)` (a BUG_ON on nonlinear skbs): bytes written at the linear tail would land in the middle of the packet, before frag 0.',
      'Details (optional): MAX_SKB_FRAGS comes from `CONFIG_MAX_SKB_FRAGS` (net/Kconfig: range 17 to 45, default 17; the course machine\'s kernel uses 17). Drivers add receive pages with `skb_add_rx_frag()`, which fills the next frags[] entry and adds the size to len, data_len and truesize together. Senders such as sendfile() and MSG_ZEROCOPY attach existing pages as fragments instead of copying them.',
    ],
    experiments: [
      'Example 1: len 1500, data_len 1372. skb_headlen is 1500 - 1372 = 128, so only bytes 0..127 can be read through skb->data; the other 1372 are in fragments.',
      'Example 2: in the program, packet byte 49 is in frag 1: 49 - 10 (linear) = 39, 39 - 24 (frag 0) = 15, and frag 1 starts at offset 4 of page1, so the byte is page1[19].',
      'Example 3: a linear skb has data_len 0, so skb_headlen equals len and skb_is_nonlinear is false. Every skb in m13-skb and m13-skbops was of this kind.',
    ],
    debug: {
      brief: 'Code appends a 2-byte trailer "!!" to a nonlinear packet by writing at the end of the linear part, because there were 6 free bytes there. The trailer appears in the middle of the packet.',
      code: "// MODEL: appending a 2-byte trailer to a nonlinear skb at the linear tail.\n#include <stdio.h>\n\nstatic unsigned char head[16] = \"0123456789\", page[16] = \"abcdefghij\";\nstruct sk_buff { unsigned int len, data_len, end; unsigned char *data; unsigned char *frag; };\n\nunsigned int skb_headlen(const struct sk_buff *skb) { return skb->len - skb->data_len; }\n\nint main(void) {\n    struct sk_buff skb = { 20, 10, 16, head, page };      // 10 linear bytes + a 10-byte frag\n    unsigned int tail = skb_headlen(&skb);\n    if (skb.end - tail >= 2) {                // \"tailroom is 6, so 2 bytes fit\"\n        skb.data[tail] = '!'; skb.data[tail + 1] = '!';\n        skb.len += 2;\n    }\n    printf(\"packet (%u bytes): \", skb.len);\n    for (unsigned int i = 0; i < skb_headlen(&skb); i++) putchar(skb.data[i]);\n    for (unsigned int i = 0; i < skb.data_len; i++) putchar(skb.frag[i]);\n    printf(\"\\n\");\n    return 0;\n}\n",
      hint: 'In which order are the bytes of a nonlinear packet read?',
      rootCause: 'The packet is the linear part followed by the fragments. Writing at the end of the linear part puts the trailer after byte 9 and before the 10 fragment bytes, so the packet reads 0123456789!!abcdefghij. That is why skb_tailroom() returns 0 for a nonlinear skb and skb_put() BUGs on one.',
      fix: 'Do not append at the linear tail of a nonlinear skb: add the trailer after the last fragment\'s bytes (in the model: write page[10] and page[11], then add 2 to data_len and to len), so it really comes last.',
    },
    quiz: [
      { q: 'An skb has len 1500 and data_len 1372. How many bytes can be read through skb->data?', options: ['128', '1500', '1372', '0'], answer: 0, explain: 'skb_headlen = len - data_len = 128.' },
      { q: 'What does skb_tailroom() return for a nonlinear skb in Linux 7.0?', options: ['0', 'end - tail', 'data_len', 'The free space in the last fragment'], answer: 0, explain: 'skb_tailroom is `skb_is_nonlinear(skb) ? 0 : skb->end - skb->tail`.' },
      { q: 'What does an skb_frag_t describe?', options: ['A page, an offset in it and a length', 'A whole extra sk_buff', 'One IP fragment', 'The free space at the tail'], answer: 0, explain: 'Each frags[] entry names part of a page: netmem, offset and len.' },
      { q: 'Why does the kernel use page fragments for a 64 KB send instead of one 64 KB buffer?', options: ['A large contiguous allocation is costly and may fail; pages can be used as they are', 'Page fragments are checksummed by the CPU faster', 'Because the MTU is 1500', 'TCP requires one fragment per segment'], answer: 0, explain: 'Contiguous high-order allocations are expensive. Fragments let the stack reference existing pages and the NIC read them with scatter-gather DMA.' },
    ],
    practical: { task: 'An skb has len 98 and data_len 84. What does skb_headlen(skb) return?', accept: ['14', '14 bytes'], hint: 'headlen = len - data_len.', explain: '98 - 84 = 14: only the Ethernet header is in the linear part.' },
  }),

  L({
    id: 'm13-nonlinear.2', title: 'Fragment list',
    summary: 'frag_list chains whole skbs behind a head skb; their bytes continue the packet and are counted in the head\'s len and data_len.',
    prerequisites: ['m13-nonlinear.1'],
    intro: [
      'Page fragments are not the only way to keep bytes outside the buffer. `skb_shinfo(skb)->frag_list` can point to a **chain of whole skbs**, linked through their `next` field. Their bytes continue the packet after the linear part and the page fragments.',
      'The head skb\'s lengths include the chained skbs: each one\'s len is added to the head\'s len **and** to its data_len, because those bytes are not in the head\'s buffer. So data_len now counts page-fragment bytes plus frag_list bytes.',
      'frag_list is used where a packet arrives as several skbs that must become one: **IP reassembly** chains the fragments of a datagram behind the first one, and some GRO paths chain received segments. `skb_has_frag_list(skb)` tells whether there is a chain, and the macro `skb_walk_frags(skb, iter)` loops over it.',
    ],
    terms: [
      { term: '`frag_list`', meaning: 'Pointer in skb_shared_info to a chain of additional skbs whose bytes continue the packet.' },
      { term: '`skb_has_frag_list()`', meaning: 'True when skb_shinfo(skb)->frag_list is not NULL.' },
      { term: '`skb_walk_frags(skb, iter)`', meaning: 'A for-loop macro over the frag_list chain, following next.' },
      { term: 'IP reassembly', meaning: 'Joining the fragments of one IP datagram back into a single packet.' },
    ],
    program: { code: "// A user-space MODEL of frag_list: whole skbs chained behind a head skb. Not kernel\n// code. Lengths are added the way Linux 7.0 inet_frag_reasm_finish() does it.\n#include <stdio.h>\n\nstruct sk_buff { unsigned int len, data_len; const char *data; struct sk_buff *next, *frag_list; };\n\nvoid chain(struct sk_buff *head, struct sk_buff **nextp, struct sk_buff *fp) {\n    *nextp = fp;                              // append fp to head's frag_list\n    head->data_len += fp->len;                // fp's bytes are outside head's linear part\n    head->len += fp->len;\n}\n\nint main(void) {\n    struct sk_buff a = { 4, 0, \"AAAA\", NULL, NULL };       // first fragment: becomes the head\n    struct sk_buff b = { 6, 0, \"BBBBBB\", NULL, NULL };\n    struct sk_buff c = { 3, 0, \"CCC\", NULL, NULL };\n    chain(&a, &a.frag_list, &b);\n    chain(&a, &b.next, &c);\n    printf(\"head: len=%u data_len=%u headlen=%u\\n\", a.len, a.data_len, a.len - a.data_len);\n    printf(\"packet: %.*s\", (int)(a.len - a.data_len), a.data);\n    for (struct sk_buff *it = a.frag_list; it; it = it->next)   // skb_walk_frags(&a, it)\n        printf(\"|%.*s\", (int)it->len, it->data);\n    printf(\"\\n\");\n    return 0;\n}\n", note: 'A user-space MODEL: three skbs hold "AAAA", "BBBBBB" and "CCC"; chain() links b and c behind a and updates a\'s lengths the way inet_frag_reasm_finish() does. Step the two chain() calls and watch a.len grow 4, 10, 13 and a.data_len 0, 6, 9. The final loop is skb_walk_frags written out.' },
    internals: [
      'The kernel macros (Linux 7.0, `include/linux/skbuff.h`; not runnable here):\n```\nstatic inline bool skb_has_frag_list(const struct sk_buff *skb)\n{\n\treturn skb_shinfo(skb)->frag_list != NULL;\n}\n\n#define skb_walk_frags(skb, iter)\t\\\n\tfor (iter = skb_shinfo(skb)->frag_list; iter; iter = iter->next)\n```',
      'In Linux 7.0 IPv4 and IPv6 reassembly share `inet_frag_reasm_finish()` (net/ipv4/inet_fragment.c). For each fragment it cannot merge into the head, it links the skb into the chain and adds `head->data_len += fp->len; head->len += fp->len; head->truesize += fp->truesize;`. `skb_gro_receive_list()` in net/core/gro.c builds a frag_list the same way for fraglist GRO.',
      'Code that reads packet bytes must handle all three places: linear part, frags[] and frag_list. `skb_copy_bits()` does: after the page fragments it runs `skb_walk_frags()` and recurses into each chained skb. Each chained skb can itself have page fragments.',
    ],
    experiments: [
      'Example 1: a head skb with 20 linear bytes and two chained skbs of 1480 bytes each: len = 20 + 1480 + 1480 = 2980, data_len = 2960, skb_headlen = 20.',
      'Example 2: in the program, after `chain(&a, &a.frag_list, &b)` the head has len 10 and data_len 6. The second call links c through b.next, not through a.frag_list: the chain is a list, and only its first skb hangs off frag_list.',
      'Example 3: an skb can have both: 14 linear bytes, two page fragments of 100 bytes and one chained skb of 50 bytes gives len 264 and data_len 250. The packet order is linear part, frag 0, frag 1, then the chained skb.',
    ],
    debug: {
      brief: 'A function copies a reassembled packet out of its skb but copies only 4 of the 13 bytes.',
      code: "// MODEL: copying a whole packet out of an skb that has a frag_list.\n#include <stdio.h>\n\nstruct sk_buff { unsigned int len, data_len, nr_frags; const char *data; struct sk_buff *next, *frag_list; };\n\nint main(void) {\n    struct sk_buff c = { 3, 0, 0, \"CCC\", NULL, NULL };\n    struct sk_buff b = { 6, 0, 0, \"BBBBBB\", &c, NULL };\n    struct sk_buff a = { 13, 9, 0, \"AAAA\", NULL, &b };     // reassembled: 4 linear + 9 chained\n    char out[32];\n    unsigned int n = 0;\n    for (unsigned int i = 0; i < a.len - a.data_len; i++) out[n++] = a.data[i];\n    for (unsigned int f = 0; f < a.nr_frags; f++) { /* copy page fragments (none here) */ }\n    out[n] = '\\0';\n    printf(\"copied %u of %u bytes: %s\\n\", n, a.len, out);\n    return 0;\n}\n",
      hint: 'data_len is 9, but there are no page fragments. Where are those 9 bytes?',
      rootCause: 'The copy handles the linear part and frags[], but not frag_list. The 9 bytes of b and c are counted in a.len and a.data_len but live in the chained skbs, so they are never copied.',
      fix: 'After the page fragments, walk the chain: for (struct sk_buff *it = a.frag_list; it; it = it->next) copy it->len bytes of it->data. In the kernel, use skb_copy_bits(), which already handles frag_list.',
    },
    quiz: [
      { q: 'A head skb has 4 linear bytes and a frag_list of two skbs with 6 and 3 bytes. What are len and data_len?', options: ['13 and 9', '4 and 9', '13 and 0', '9 and 4'], answer: 0, explain: 'len counts every byte (4 + 6 + 3); data_len counts the bytes outside the head\'s buffer (6 + 3).' },
      { q: 'What does frag_list point to?', options: ['A chain of whole skbs linked through next', 'An array of page fragments', 'The list of free pages', 'The previous skb in the socket queue'], answer: 0, explain: 'frags[] holds page fragments; frag_list holds whole sk_buffs.' },
      { q: 'Which kernel macro loops over an skb\'s frag_list?', options: ['skb_walk_frags', 'skb_queue_walk', 'list_for_each', 'skb_frag_foreach_page'], answer: 0, explain: 'skb_walk_frags(skb, iter) is a for-loop from skb_shinfo(skb)->frag_list along iter->next.' },
      { q: 'Which part of the stack builds a frag_list when it joins the pieces of one datagram?', options: ['IP reassembly', 'skb_push', 'The qdisc', 'eth_type_trans'], answer: 0, explain: 'inet_frag_reasm_finish() chains the fragments\' skbs behind the head skb.' },
    ],
    practical: { task: 'A reassembled datagram has a head skb with 20 linear bytes, no page fragments, and two chained skbs of 1480 bytes each. What is the head skb\'s data_len?', accept: ['2960', '2960 bytes'], hint: 'data_len counts every byte outside the head\'s buffer.', explain: '1480 + 1480 = 2960. len is 2980.' },
  }),

  L({
    id: 'm13-nonlinear.3', title: 'Ensure linear data',
    summary: 'Before reading a header through skb->data, call pskb_may_pull(skb, n): it moves bytes from the fragments into the linear part and returns false if the packet is too short.',
    prerequisites: ['m13-nonlinear.2'],
    intro: [
      'The rule that follows from the last two parts: **you may only read through skb->data the bytes that are in the linear part.** Many drivers put only the first bytes of a frame (sometimes only the Ethernet header) in the buffer and leave the rest in pages, so a protocol cannot assume its header is linear.',
      '`pskb_may_pull(skb, n)` makes the first n bytes linear. If n <= skb_headlen it returns true at once. If n > len, the packet is too short and it returns false. Otherwise it copies the missing bytes out of the fragments into the linear part (growing the buffer if needed), takes them off the fragments, and returns true. len does not change; data_len shrinks and skb_headlen grows.',
      'Despite the name, it does not move data. After it, the header can be read through skb->data. Because it may give the skb a new buffer, any pointer into the old skb->data is stale afterwards and must be recomputed.',
    ],
    terms: [
      { term: '`pskb_may_pull(skb, n)`', meaning: 'Make the first n bytes linear; returns true on success, false if the packet is too short or memory runs out.' },
      { term: '`__pskb_pull_tail()`', meaning: 'The function pskb_may_pull calls to copy bytes from the fragments to the linear part; it may reallocate the head.' },
      { term: '`skb_header_pointer()`', meaning: 'Return a pointer to n bytes at an offset, copying them into a caller buffer if they are not linear; does not change the skb.' },
      { term: 'Stale pointer', meaning: 'A pointer that still holds the address of memory that was freed or replaced.' },
    ],
    program: { code: "// A user-space MODEL of pskb_may_pull(): copy bytes from frag 0 into the linear\n// part until the first len bytes are linear. Not kernel code (no reallocation here).\n#include <stdio.h>\n#include <stdbool.h>\n#include <string.h>\n\nstatic unsigned char head[64], page[128];\nstruct frag { unsigned char *page; unsigned int offset, size; };\nstruct sk_buff { unsigned int len, data_len, end; unsigned char *data; struct frag frag0; };\n\nunsigned int skb_headlen(const struct sk_buff *skb) { return skb->len - skb->data_len; }\n\nbool pskb_may_pull(struct sk_buff *skb, unsigned int len) {\n    unsigned int hl = skb_headlen(skb), need = len - hl;\n    if (len <= hl) return true;               // already linear: nothing to do\n    if (len > skb->len) return false;         // the packet is too short\n    if (need > skb->end - hl) return false;   // the kernel would grow the head instead\n    memcpy(skb->data + hl, skb->frag0.page + skb->frag0.offset, need);\n    skb->frag0.offset += need; skb->frag0.size -= need; skb->data_len -= need;\n    return true;\n}\n\nint main(void) {\n    memset(head, 0xee, 14);                   // the driver copied only the Ethernet header\n    page[0] = 0x45; page[9] = 17;             // IPv4 header in the page: version 4, protocol UDP\n    struct sk_buff skb = { 14 + 84, 84, sizeof head, head, { page, 0, 84 } };\n    printf(\"headlen=%u data_len=%u\\n\", skb_headlen(&skb), skb.data_len);\n    if (!pskb_may_pull(&skb, 14 + 20)) return 0;\n    printf(\"after pskb_may_pull(34): headlen=%u data_len=%u frag0 offset=%u\\n\",\n           skb_headlen(&skb), skb.data_len, skb.frag0.offset);\n    printf(\"version %u, protocol %u (read through data)\\n\", skb.data[14] >> 4, skb.data[23]);\n    printf(\"pskb_may_pull(200): %s\\n\", pskb_may_pull(&skb, 200) ? \"true\" : \"false\");\n    return 0;\n}\n", note: 'A user-space MODEL of pskb_may_pull: it copies from frag 0 into the free space of the head and never reallocates. Step the call with 34: headlen grows from 14 to 34, data_len drops from 84 to 64, frag 0 now starts at offset 20, and only then is the IPv4 header read through data. The call with 200 returns false: the packet is only 98 bytes.' },
    internals: [
      'The kernel code (Linux 7.0, `include/linux/skbuff.h`; not runnable here):\n```\nstatic inline enum skb_drop_reason\npskb_may_pull_reason(struct sk_buff *skb, unsigned int len)\n{\n\tDEBUG_NET_WARN_ON_ONCE(len > INT_MAX);\n\tskb_might_realloc(skb);\n\n\tif (likely(len <= skb_headlen(skb)))\n\t\treturn SKB_NOT_DROPPED_YET;\n\n\tif (unlikely(len > skb->len))\n\t\treturn SKB_DROP_REASON_PKT_TOO_SMALL;\n\n\tif (unlikely(!__pskb_pull_tail(skb, len - skb_headlen(skb))))\n\t\treturn SKB_DROP_REASON_NOMEM;\n\n\treturn SKB_NOT_DROPPED_YET;\n}\n\nstatic inline bool pskb_may_pull(struct sk_buff *skb, unsigned int len)\n{\n\treturn pskb_may_pull_reason(skb, len) == SKB_NOT_DROPPED_YET;\n}\n```\nIn 7.0 pskb_may_pull returns bool; the _reason variant tells a caller why it failed.',
      '`__pskb_pull_tail()` (net/core/skbuff.c) calls `pskb_expand_head()` when the tailroom is too small or the skb is cloned, so the head may move. Its comment says: "All the pointers pointing into skb header may change and must be reloaded after call to this function." `ip_rcv_core()` in net/ipv4/ip_input.c shows the pattern: `pskb_may_pull(skb, sizeof(struct iphdr))`, then `iph = ip_hdr(skb)`, then `pskb_may_pull(skb, iph->ihl*4)` for the options, then `iph = ip_hdr(skb)` again.',
      'For reading without changing the skb, `skb_header_pointer(skb, offset, len, buffer)` returns `skb->data + offset` when the bytes are linear and otherwise copies them into `buffer` with `skb_copy_bits()`; it returns NULL if the packet is too short. Netfilter and packet parsers use it.',
    ],
    experiments: [
      'Example 1: headlen 14, len 98. `pskb_may_pull(skb, 34)` copies 20 bytes from frag 0: headlen 34, data_len 64, len still 98.',
      'Example 2: headlen 34. `pskb_may_pull(skb, 20)` returns true at once and copies nothing: 20 <= 34.',
      'Example 3: len 98. `pskb_may_pull(skb, 200)` returns false: SKB_DROP_REASON_PKT_TOO_SMALL inside, false outside. The caller drops the packet as too short.',
    ],
    debug: {
      brief: 'A receive function reads the IPv4 header straight through skb->data. The driver copied only the Ethernet header into the linear part, and every packet is dropped as malformed even though the bytes in the page are a valid IPv4 header.',
      code: "// MODEL of a nonlinear sk_buff: 14 bytes in the linear part, the rest in a page fragment.\n#include <stdio.h>\n#include <string.h>\n\nstatic unsigned char head[64], page[128];\nstruct sk_buff { unsigned int len, data_len; unsigned char *data; unsigned char *frag0; };\n\nunsigned int skb_headlen(const struct sk_buff *skb) { return skb->len - skb->data_len; }\n\nint main(void) {\n    unsigned char eth[14] = { 2,0,0,0,0,2, 2,0,0,0,0,1, 0x08,0x00 };\n    unsigned char ip[20]  = { 0x45,0x00,0x00,0x54, 0,0,0x40,0, 0x40,0x01,0,0, 10,0,0,1, 10,0,0,2 };\n    memcpy(head, eth, 14);                    // the driver copied only the MAC header\n    memcpy(page, ip, 20);                     // IPv4 header and payload stay in the page\n    struct sk_buff skb = { 14 + 84, 84, head, page };\n    printf(\"len %u, headlen %u\\n\", skb.len, skb_headlen(&skb));\n    const unsigned char *iph = skb.data + 14; // IPv4 header right after Ethernet\n    if (iph[0] >> 4 != 4) printf(\"version %u: dropped as malformed\\n\", iph[0] >> 4);\n    else printf(\"IPv4, protocol %u\\n\", iph[9]);\n    return 0;\n}\n",
      hint: 'Print skb_headlen(). Which offsets can be read through skb->data?',
      rootCause: 'headlen is 14: only the Ethernet header is linear. The IPv4 header is in frag 0, so skb.data + 14 points past the linear bytes into unused buffer memory (zeros here; in the kernel, whatever was left there). Version 0 is read and the packet is dropped.',
      fix: 'Make the header linear first, and only then compute the pointer: if (!pskb_may_pull(skb, 14 + 20)) drop; iph = skb->data + 14;. In the real stack data already points at the IP header there, so ip_rcv_core() calls pskb_may_pull(skb, sizeof(struct iphdr)).',
    },
    quiz: [
      { q: 'What does pskb_may_pull(skb, 20) return when skb_headlen(skb) is 34?', options: ['true, without copying anything', 'false', 'true, after copying 20 bytes', 'A pointer to byte 20'], answer: 0, explain: 'The first test is len <= skb_headlen(skb): the 20 bytes are already linear.' },
      { q: 'skb->len is 60. What does pskb_may_pull(skb, 100) return?', options: ['false', 'true', 'It BUG()s', 'It pads the packet to 100 bytes'], answer: 0, explain: 'len > skb->len gives SKB_DROP_REASON_PKT_TOO_SMALL, so pskb_may_pull returns false.' },
      { q: 'Code saves iph = ip_hdr(skb), then calls pskb_may_pull(skb, 60), then reads iph->ttl. What is the risk?', options: ['pskb_may_pull may have reallocated the head, so iph can point at freed memory', 'None: the bytes never move', 'pskb_may_pull zeroes the header', 'ttl is moved into a fragment'], answer: 0, explain: '__pskb_pull_tail may call pskb_expand_head, which gives the skb a new head. Recompute header pointers after the call.' },
      { q: 'How does skb_header_pointer() differ from pskb_may_pull()?', options: ['It copies non-linear bytes into a caller buffer and leaves the skb unchanged', 'It always reallocates the head', 'It moves data forward', 'It only works on linear skbs'], answer: 0, explain: 'It returns skb->data + offset when the bytes are linear, otherwise a copy in the caller\'s buffer, or NULL if the packet is too short.' },
    ],
    practical: { task: 'Which kernel function must you call so that the first n bytes of an skb can be read through skb->data? (function name)', accept: ['pskb_may_pull', 'pskb_may_pull()', 'pskb_may_pull(skb, n)'], hint: 'It "may pull" bytes into the linear part.', explain: 'pskb_may_pull(skb, n) returns true once the first n bytes are linear.' },
  }),
];
