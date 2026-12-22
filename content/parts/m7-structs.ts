import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-structs split into 2 one-idea lessons: nested structures (simulated), then packed layout. The packed
// program runs with real gcc: __attribute__((packed)) is a GNU extension the simulator does not parse
// (gcc -std=c17 -Wpedantic accepts it without a diagnostic).
export const parts: Lesson[] = [
  L({
    id: 'm7-structs.1', title: 'Nested structures',
    summary: 'A struct member can itself be a struct. You reach its fields with two dots, and it is placed and padded like any other member.',
    prerequisites: ['m3-struct', 'm3-union', 'm1-endian'],
    intro: [
      'A **nested structure** is a struct member whose type is itself a struct: a box inside a box. A packet\'s metadata might hold a `struct vlan_tag` inside a `struct pkt_meta`. Nesting lets you name a group of fields once and reuse it in many structs.',
      'Reach the inner fields with two dots: `m.tag.tci` is the member tci of the member tag of m. Through a pointer, the arrow comes first: `p->tag.tci`. A **designated initializer** fills the inner struct in place: `{ .in_port = 3, .tag = { .tpid = 0x8100, .tci = 100 } }`.',
      'In memory, the inner struct is placed like any other member: at an offset that is a multiple of its own **alignment**, which is **the strictest alignment of its members**. Its internal layout, **padding** included, comes along unchanged.',
    ],
    terms: [
      { term: 'Nested structure', meaning: 'A struct used as the type of a member of another struct.' },
      { term: 'Designated initializer', meaning: 'C99 syntax that names the member being initialized: { .in_port = 3, .tag = { .tci = 100 } }.' },
      { term: 'Alignment', meaning: 'The number an object\'s address must be a multiple of. On x86-64 Linux: uint16_t 2, uint32_t 4, uint64_t and pointers 8.' },
      { term: 'Padding', meaning: 'Unused bytes the compiler inserts between members, or at the end (tail padding), to keep members aligned.' },
    ],
    lab: { id: 'm7-layout', props: { preset: 'nested' }, caption: 'The nested preset shows struct vlan_tag inside struct pkt_meta. Step through it: each step places one member at the next offset its alignment allows, and the byte grid fills in with the member\'s name or with hatched padding. Leave "packed" unticked for now.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

struct vlan_tag {                 // 802.1Q tag: 4 bytes
    uint16_t tpid;
    uint16_t tci;
};

struct pkt_meta {
    uint8_t in_port;
    struct vlan_tag tag;          // a member whose type is a struct
    uint32_t hash;
};

int main(void) {
    struct pkt_meta m = { .in_port = 3, .tag = { .tpid = 0x8100, .tci = 100 }, .hash = 7 };
    struct pkt_meta *p = &m;
    printf("m.tag.tci = %u\\n", (unsigned)m.tag.tci);           // two dots: member of a member
    p->tag.tci = 200;                                           // through a pointer: -> then .
    printf("after p->tag.tci = 200: %u\\n", (unsigned)m.tag.tci);
    printf("sizeof: vlan_tag %zu, pkt_meta %zu\\n", sizeof(struct vlan_tag), sizeof(struct pkt_meta));
    printf("tag at offset %d, hash at offset %d\\n",
           (int)((char *)&m.tag - (char *)&m), (int)((char *)&m.hash - (char *)&m));
    return 0;
}
`, note: 'Open m in the Variables panel: tag appears as a struct inside it. p->tag.tci = 200 changes m itself, because p points at m. The last line subtracts the start address of m from the address of each member, which gives its offset in bytes: tag starts at 2 (one padding byte after in_port), hash at 8.' },
    internals: [
      '**Rules.** On x86-64 the layout rules come from the System V ABI. A scalar\'s alignment is its size. A struct\'s alignment is the largest alignment of its members, and its size is rounded up to a multiple of that alignment, so every element of an array starts aligned. The C standard itself only says padding may exist; the exact rules come from the platform ABI.',
      '**Place.** In `struct pkt_meta`, in_port is at 0. The nested tag has alignment 2 (its members are uint16_t), so it goes at 2 after one padding byte and takes bytes 2-5.',
      '**Round up.** hash has alignment 4, so offset 6 rounds up to 8, after two more padding bytes. 8 + 4 = 12, already a multiple of 4: sizeof is 12.',
      '**Copy.** Assigning or passing a nested struct copies all of its bytes, like any struct. `struct vlan_tag t = m.tag;` gives an independent copy: changing t.tci does not change m.tag.tci.',
    ],
    experiments: [
      'Example 1: `struct in { uint16_t s; uint32_t i; };` is 8 bytes with alignment 4 (s at 0, 2 padding bytes, i at 4). In `struct outer { char c; struct in in; char d; };` c is at 0, in at 4, d at 12, and 3 tail padding bytes round the size up to 16.',
      'Example 2: `struct vlan_tag t = m.tag; t.tci = 5;` leaves m.tag.tci unchanged. t is a separate 4-byte copy of the inner struct.',
      'Example 3: order the members largest alignment first, `struct pkt_meta { uint32_t hash; struct vlan_tag tag; uint8_t in_port; };`. hash lands at 0, tag at 4, in_port at 8: 9 bytes of data, rounded up to 12. Same size here, but the padding has moved to the end.',
      'In the lab, choose struct port_stats and predict where each padding byte goes before pressing Next. Then tick "largest alignment first": how many bytes are saved?',
    ],
    debug: {
      brief: 'set_vlan() should change the VLAN id stored in m to 20, but the program prints `vlan = 10`. Step into set_vlan and watch which variable changes.',
      code: `#include <stdio.h>
#include <stdint.h>

struct vlan_tag { uint16_t tpid; uint16_t tci; };
struct pkt_meta { uint8_t in_port; struct vlan_tag tag; uint32_t hash; };

void set_vlan(struct vlan_tag t, uint16_t vid) {
    t.tci = vid;
}

int main(void) {
    struct pkt_meta m = { .in_port = 1, .tag = { .tpid = 0x8100, .tci = 10 } };
    set_vlan(m.tag, 20);
    printf("vlan = %u\\n", (unsigned)m.tag.tci);
    return 0;
}
`,
      hint: 'What does C pass to a function when the argument is a struct?',
      rootCause: 'A struct argument is passed by value: set_vlan receives a copy of m.tag and changes the copy, which disappears when the function returns. gcc -Wextra even warns "parameter \'t\' set but not used".',
      fix: 'Pass a pointer to the inner struct: `void set_vlan(struct vlan_tag *t, uint16_t vid) { t->tci = vid; }` and call `set_vlan(&m.tag, 20);`.',
    },
    quiz: [
      { q: 'p is a struct pkt_meta *. Which expression reads the tci field of its nested tag?', options: ['p->tag.tci', 'p.tag->tci', 'p->tag->tci', 'p.tag.tci'], answer: 0, explain: 'p is a pointer, so -> reaches tag; tag is a struct (not a pointer), so . reaches tci.' },
      { q: 'On x86-64 Linux, what is sizeof(struct outer)?', code: 'struct in    { uint16_t s; uint32_t i; };\nstruct outer { char c; struct in in; char d; };', options: ['8', '10', '12', '16'], answer: 3, explain: 'struct in is 8 bytes with alignment 4. In outer: c at 0, in at 4, d at 12, then 3 tail padding bytes to reach a multiple of 4: 16. Checked with gcc 13.3.' },
      { q: 'What decides the alignment of a nested struct member?', options: ['The strictest alignment among its own members', 'Always 8 on x86-64', 'Its size', 'The alignment of the member before it'], answer: 0, explain: 'A struct\'s alignment is the largest alignment of its members: 2 for struct vlan_tag, 4 for struct in.' },
    ],
    practical: { task: 'On x86-64 Linux, what is sizeof(struct s) for struct s { char a; double b; char c; }?', accept: ['24'], hint: 'b needs an offset that is a multiple of 8, and the size must be a multiple of 8 too.', explain: 'a at 0, 7 padding bytes, b at 8, c at 16, then 7 tail padding bytes: 24.' },
  }),

  L({
    id: 'm7-structs.2', title: 'Packed layout',
    summary: 'A packed struct has no padding, so it can match a wire format byte for byte. The price is unaligned members.',
    prerequisites: ['m7-structs.1'],
    intro: [
      'Padding is invisible inside one program. It matters as soon as bytes leave the program: a network header, a file format, a hardware register block. Those layouts are fixed byte by byte by a specification; that exact byte layout is a **wire format**. An Ethernet header is exactly 14 bytes: 6 destination, 6 source, 2 EtherType. One padding byte in the struct and it describes the wrong bytes.',
      'A **packed structure** has no padding anywhere. `__attribute__((packed))` after a struct tells gcc to place each member right after the previous one and to give the struct alignment 1. It is a gcc and clang extension, **not standard C** (`#pragma pack(1)` is the spelling MSVC understands). `gcc -std=c17 -Wpedantic` accepts it without a warning.',
      'The price: a member can now sit at an address that is not a multiple of its alignment, and reading it is an **unaligned access**. x86-64 handles that; some other CPUs fault or need extra instructions.',
      'Guard the layout at compile time. Put a **_Static_assert** next to a packed struct: `_Static_assert(sizeof(struct eth_hdr) == 14, "...")` stops compilation with your message if the size ever changes. The offsetof macro from <stddef.h> gives each member\'s byte offset, so you can check the fields too.',
    ],
    terms: [
      { term: 'Packed structure', meaning: 'A struct declared with __attribute__((packed)): no padding, alignment 1. A compiler extension.' },
      { term: 'Wire format', meaning: 'The exact byte layout of data on a network or in a file, defined by a protocol specification.' },
      { term: '_Static_assert', meaning: 'A C11 compile-time check: compilation fails with your message if the condition is false.' },
      { term: 'Unaligned access', meaning: 'Reading or writing a multi-byte value at an address that is not a multiple of its alignment.' },
      { term: 'offsetof', meaning: 'A macro from <stddef.h>: offsetof(struct t, m) is the byte offset of member m.' },
    ],
    lab: { id: 'm7-layout', props: { preset: 'nested' }, caption: 'Step through struct pkt_meta unpacked and note sizeof. Then tick "packed" and step again: every member now starts right after the previous one. Finally pick the Ethernet header preset: it needs no padding even unpacked.' },
    program: { realOnly: true, code: `#include <stdio.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

struct vlan_tag { uint16_t tpid; uint16_t tci; };
struct pkt_meta { uint8_t in_port; struct vlan_tag tag; uint32_t hash; };
struct pkt_meta_packed { uint8_t in_port; struct vlan_tag tag; uint32_t hash; } __attribute__((packed));

struct eth_hdr { uint8_t dst[6]; uint8_t src[6]; uint16_t type; } __attribute__((packed));
_Static_assert(sizeof(struct eth_hdr) == 14, "eth_hdr must match the 14-byte wire format");

int main(void) {
    printf("natural: sizeof %zu, tag at %zu, hash at %zu\\n", sizeof(struct pkt_meta),
           offsetof(struct pkt_meta, tag), offsetof(struct pkt_meta, hash));
    printf("packed:  sizeof %zu, tag at %zu, hash at %zu\\n", sizeof(struct pkt_meta_packed),
           offsetof(struct pkt_meta_packed, tag), offsetof(struct pkt_meta_packed, hash));
    const uint8_t frame[14] = { 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,     // destination
                                0x02, 0x00, 0x00, 0x00, 0x00, 0x0a,     // source
                                0x08, 0x06 };                           // EtherType 0x0806 (ARP)
    struct eth_hdr h;
    memcpy(&h, frame, sizeof h);              // the 14 wire bytes land exactly on the fields
    printf("eth_hdr: sizeof %zu, src ends in %02x, type read on x86-64: 0x%04x\\n",
           sizeof h, (unsigned)h.src[5], (unsigned)h.type);
    return 0;
}
`, note: 'Real gcc on x86-64 (the simulator does not understand __attribute__). Compare the first two lines: packing removes the 3 padding bytes, so hash moves from offset 8 to 5 and the size drops from 12 to 9. The EtherType bytes 08 06 read as 0x0608: packing removes padding, it does not change byte order.' },
    internals: [
      '**Lay out.** Packed gives every member alignment 1, and the struct too: in_port at 0, tag at 1, hash at 5, sizeof 9. Packing the outer struct does not repack a nested struct type that was declared without packed: its own internal padding stays. Arrays of a packed struct have no tail padding, so their elements are unaligned too.',
      '**Access.** x86-64 allows unaligned loads and stores, and they are usually as fast as aligned ones unless they cross a cache-line boundary. Some other architectures (older ARM cores, many microcontrollers) fault or need several instructions. Because gcc knows a packed member may be unaligned, it generates safe code when you access it as `h.type`. Taking its address loses that knowledge: `uint32_t *q = &pk.hash;` makes gcc warn "taking address of packed member ... may result in an unaligned pointer value" (-Waddress-of-packed-member, on by default since gcc 9). Reading through such a pointer is not something to rely on.',
      '**Byte order.** Packed is not about byte order. Protocols send multi-byte fields big-endian (network byte order), while x86-64 is little-endian, so the EtherType bytes 08 06 read as 0x0608. Convert with `ntohs()` from <arpa/inet.h> (POSIX) or by swapping the bytes.',
      '**Alternative.** Many codebases avoid packed structs for parsing. They copy each field out of the byte buffer with `memcpy` at known offsets, then convert byte order, which works with any compiler. The Linux kernel uses both styles: its `struct ethhdr` is declared with `__attribute__((packed))`.',
    ],
    experiments: [
      'Example 1: `struct s { char a; double b; char c; }` is 24 bytes on x86-64 Linux. With `__attribute__((packed))` it is 1 + 8 + 1 = 10 bytes, and b sits at offset 1.',
      'Example 2: pack only the outer struct of `struct in { uint16_t s; uint32_t i; }; struct outer { char c; struct in in; char d; }`. The size is 1 + 8 + 1 = 10, not 7: the 2 padding bytes inside struct in remain, because that type was not packed.',
      'Example 3: remove `__attribute__((packed))` from struct eth_hdr. The _Static_assert still passes, because 6 + 6 + 2 bytes need no padding. Add a uint32_t member at the end and compilation stops with "eth_hdr must match the 14-byte wire format".',
      'In the program, add `uint32_t *q = &((struct pkt_meta_packed){0}).hash;` to main and read the warning gcc prints (do not dereference q).',
    ],
    debug: {
      brief: 'A message header on the wire is 5 bytes: a 1-byte type and a 4-byte little-endian length of 64. The program copies the header into a struct and prints `len = 3434850816`. Find out which bytes ended up in len.',
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

// Wire format: 1 byte type, then a 4-byte little-endian length: 5 bytes in total
struct msg_hdr {
    uint8_t  type;
    uint32_t len;
};

int main(void) {
    // type 1, len 64, then three payload bytes
    const uint8_t wire[8] = { 0x01, 0x40, 0x00, 0x00, 0x00, 0xaa, 0xbb, 0xcc };
    struct msg_hdr h = {0};
    memcpy(&h, wire, sizeof h);
    printf("sizeof h = %zu, type = %u, len = %u\\n", sizeof h, (unsigned)h.type, (unsigned)h.len);
    return 0;
}
`,
      hint: 'Look at sizeof h. How many bytes did memcpy copy, and at what offset does len start?',
      rootCause: 'struct msg_hdr is not packed, so there are 3 padding bytes after type and len starts at offset 4: sizeof is 8, not 5. memcpy copied 8 bytes; the length bytes 40 00 00 landed in the padding, and len got wire[4..7] = 00 aa bb cc, which is 0xccbbaa00 = 3434850816 read little-endian.',
      fix: 'Declare the struct with __attribute__((packed)) and add _Static_assert(sizeof(struct msg_hdr) == 5, "wire size"), or skip the struct layout: h.type = wire[0]; memcpy(&h.len, wire + 1, 4);.',
    },
    quiz: [
      { q: 'struct outer { char c; struct in in; char d; } is declared __attribute__((packed)); struct in { uint16_t s; uint32_t i; } is not. sizeof(struct outer) on x86-64 with gcc?', options: ['7', '8', '10', '16'], answer: 2, explain: 'Packing removes padding in outer: 1 + 8 + 1 = 10. The 2 padding bytes inside struct in remain, because that type was not packed.' },
      { q: 'A packed header has a uint16_t type field holding the wire bytes 08 00 (IPv4). On x86-64, h.type == ?', options: ['0x0800', '0x0008', '0x8000', 'It depends on packing'], answer: 1, explain: 'x86-64 is little-endian: the first byte, 08, is the low byte, so the value is 0x0008. Packing only removes padding; ntohs() gives 0x0800.' },
      { q: 'What does gcc do with `uint32_t *q = &pk.hash;` when pk is a packed struct?', options: ['Warns that the pointer may be unaligned (-Waddress-of-packed-member)', 'Refuses to compile it', 'Silently re-aligns hash', 'Nothing: it is always safe'], answer: 0, explain: 'hash may sit at an unaligned address, and a plain uint32_t * tells later code it is aligned. gcc 9 and later warn by default.' },
      { q: 'Is __attribute__((packed)) part of standard C17?', options: ['No: it is a gcc/clang extension', 'Yes, since C11', 'Yes, but only for structs with arrays', 'Yes, it is the same as _Alignas(1)'], answer: 0, explain: 'The standard has no way to remove padding. packed is an extension; MSVC uses #pragma pack instead.' },
    ],
    practical: { task: 'struct s { char a; double b; char c; } on x86-64 Linux is 24 bytes. What is its sizeof with __attribute__((packed))?', accept: ['10'], hint: 'No padding at all.', explain: '1 + 8 + 1 = 10 bytes, alignment 1.' },
  }),
];
