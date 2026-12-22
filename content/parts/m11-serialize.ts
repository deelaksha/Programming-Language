import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

// m11-serialize split into 2 one-idea lessons: writing a message field by field (serialize), then
// reading it back with bounds checks (parse). Both programs are simulated (no offsetof: sizeof shows
// the padding instead). The struct-overlay mistake is part 1's debug; a missing length check is part 2's
// debug, written so the over-read stays inside the array (it reads stale zero bytes, never out of bounds).
export const parts: Lesson[] = [
  L({
    id: 'm11-serialize.1', title: 'Serialize: writing a wire format',
    summary: 'Serializing writes each field of a message into a byte buffer at a fixed offset, in network byte order. How the struct sits in memory does not matter.',
    prerequisites: ['m11-byteorder', 'm3-struct'],
    intro: [
      '**Serialization** turns values in memory into a sequence of bytes with an agreed **wire format**: field N starts at byte offset X, is Y bytes long, and is stored big-endian. Every protocol header in this module is such a format.',
      '**A C struct is not a wire format.** To meet each member\'s **alignment**, the compiler may insert **padding**, and multi-byte members are stored in the CPU\'s byte order (little-endian on x86-64). `struct msg { uint8_t type; uint32_t seq; uint16_t len; }` takes 12 bytes in memory, but the message on the wire is 7 bytes: type (1), seq (4), len (2).',
      'The robust method writes **field by field at explicit offsets**, one byte at a time. `put_u32(buf + 1, seq)` stores seq\'s four bytes, most significant first, at offsets 1-4. Shifts and masks pick the bytes, so the result does not depend on the compiler\'s layout, the CPU\'s byte order or the buffer\'s alignment.',
    ],
    terms: [
      { term: 'Serialization', meaning: 'Convert in-memory values into a byte sequence in a defined format.' },
      { term: 'Wire format', meaning: 'The exact byte layout of a message as transmitted: offset, size and byte order of each field.' },
      { term: 'Padding', meaning: 'Unused bytes the compiler inserts between or after struct members to satisfy alignment.' },
      { term: 'Alignment', meaning: 'The rule that a type is stored at an address that is a multiple of some number (4 for uint32_t on x86-64).' },
    ],
    lab: { id: 'm11-packet', caption: 'Step through the packet: each step writes one field into the next bytes. Open "As a C array" to see the finished bytes, then change the data length and watch which length fields change.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

struct msg { uint8_t type; uint32_t seq; uint16_t len; };   // in memory: 12 bytes

// Wire format: type(1) seq(4) len(2) = 7 bytes, big-endian, no padding
int put_u16(uint8_t *p, uint16_t v) { p[0] = (uint8_t)(v >> 8); p[1] = (uint8_t)v; return 2; }
int put_u32(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v >> 24); p[1] = (uint8_t)(v >> 16);
    p[2] = (uint8_t)(v >> 8);  p[3] = (uint8_t)v;
    return 4;
}

int serialize(const struct msg *m, uint8_t *buf) {
    int off = 0;
    buf[off++] = m->type;                 // byte 0
    off += put_u32(buf + off, m->seq);    // bytes 1-4
    off += put_u16(buf + off, m->len);    // bytes 5-6
    return off;
}

int main(void) {
    struct msg m = {2, 0x01020304, 300};
    uint8_t buf[16];
    int n = serialize(&m, buf);
    printf("sizeof(struct msg) = %zu, wire bytes = %d\\n", sizeof m, n);
    for (int i = 0; i < n; i++) printf("%02x ", buf[i]);
    printf("\\n");
    return 0;
}
`, note: 'serialize() keeps an offset off and advances it by the size of each field it writes, so the next field lands right after the previous one. Watch buf fill in: 02 (type), 01 02 03 04 (seq, most significant byte first), 01 2c (len 300 = 0x012c). The struct is 12 bytes, the message 7.' },
    internals: [
      '**Layout.** On x86-64 Linux, struct layout follows the System V ABI: type at offset 0, three padding bytes, seq at 4 (a multiple of 4), len at 8, and two trailing padding bytes so the size (12) is a multiple of the struct\'s alignment (4). C leaves layout to the implementation, which is exactly why a struct cannot be a wire format.',
      '**Write.** Each put_ function uses only shifts and byte stores: `(uint8_t)(v >> 24)` is the most significant byte on every CPU. There is no pointer cast, so there is no alignment requirement (buf + 1 is an odd address) and no aliasing question.',
      '**Avoid.** gcc\'s `__attribute__((packed))` removes padding, but packed members may be misaligned and are still stored in host byte order; gcc warns with -Waddress-of-packed-member when you take the address of one. Bit-fields are worse for wire formats, because their order inside a byte is implementation-defined. Writing bytes explicitly avoids both.',
    ],
    experiments: [
      'Example 1: put_u16(p, 300). 300 = 0x012c, so p[0] = 0x01 and p[1] = 0x2c. A little-endian x86-64 holds the same value in memory as 2c 01.',
      'Example 2: reorder the struct to `struct { uint32_t seq; uint16_t len; uint8_t type; }`. With gcc on x86-64 that gives offsets 0, 4, 6 and sizeof 8 (one trailing padding byte). The wire format is still 7 bytes in the order type, seq, len: struct order and wire order are separate decisions.',
      'Example 3: add a 2-byte checksum field after len and the wire format becomes 9 bytes. serialize() needs one more `off += put_u16(buf + off, m->csum);`, and no existing offset changes, because fields are only appended.',
      'In the program, change seq to 0xdeadbeef and len to 7. Predict the 7 bytes before running.',
    ],
    debug: {
      brief: 'This sender "serializes" the message by copying the struct into the buffer. The receiver expects the 7 bytes 02 01 02 03 04 01 2c, but the program prints `02 00 00 00 04 03 02 01 2c 01 00 00`. Explain every difference.',
      code: `#include <stdio.h>
#include <stdint.h>
#include <string.h>

struct msg { uint8_t type; uint32_t seq; uint16_t len; };

int main(void) {
    struct msg m;
    memset(&m, 0, sizeof m);              // so the padding bytes print as 00
    m.type = 2;
    m.seq = 0x01020304;
    m.len = 300;
    uint8_t buf[16];
    memcpy(buf, &m, sizeof m);            // "serialize" by copying the struct
    for (size_t i = 0; i < sizeof m; i++) printf("%02x ", buf[i]);
    printf("\\n");
    return 0;
}
`,
      hint: 'Where does the struct put seq, and in which byte order does x86-64 store it?',
      rootCause: 'Copying the struct sends its memory layout, not the wire format. Bytes 1-3 are padding (they would be leftover garbage without the memset). seq is at offset 4 and stored little-endian (04 03 02 01), len at offset 8 is little-endian too (2c 01), and two trailing padding bytes make 12 bytes instead of 7.',
      fix: 'Write each field at its wire offset in big-endian order, as serialize() does: `buf[0] = m.type; put_u32(buf + 1, m.seq); put_u16(buf + 5, m.len);`.',
    },
    quiz: [
      { q: 'On x86-64 with gcc, what is sizeof(struct { uint8_t a; uint16_t b; uint8_t c; })?', options: ['6', '4', '5', '8'], answer: 0, explain: 'a at 0, one padding byte, b at 2-3, c at 4, then one trailing padding byte so the size is a multiple of 2.' },
      { q: 'What bytes does put_u16(p, 0x1234) (the version in the program) store in p[0] and p[1]?', options: ['12 34', '34 12', '00 12', '12 00'], answer: 0, explain: 'The most significant byte goes first: p[0] = 0x12, p[1] = 0x34, on any CPU.' },
      { q: 'Why is writing four byte stores more portable than `*(uint32_t *)(buf + 1) = htonl(v);`?', options: ['Byte stores have no alignment or aliasing requirement and set the byte order explicitly', 'Byte stores are always faster', 'htonl is not in any standard', 'It is not more portable'], answer: 0, explain: 'buf + 1 is misaligned for a uint32_t, and accessing a uint8_t array through a uint32_t lvalue breaks C\'s aliasing rules. Byte stores avoid both.' },
    ],
    practical: { task: 'The wire format is type(1) seq(4) len(2). At which byte offset does len start?', accept: ['5'], hint: '1 + 4.', explain: 'type is byte 0, seq is bytes 1-4, len is bytes 5-6.' },
  }),

  L({
    id: 'm11-serialize.2', title: 'Parse: reading bytes back safely',
    summary: 'Parsing reads each field back from its wire offset. Before every read, it checks that enough bytes arrived.',
    prerequisites: ['m11-serialize.1'],
    intro: [
      '**Parsing** (**deserialization**) is the reverse of part 1: read each field from its wire offset and rebuild the value, most significant byte first. `get_u32(buf + 1)` shifts the four bytes at offsets 1-4 back into one uint32_t.',
      'Bytes from the network are **untrusted input**. A **truncated message** can be shorter than its header, and a length field inside it can claim more bytes than actually arrived. A parser that believes them reads past the end of the data. Packet parsers in kernels, firewalls and capture tools have had many security holes from exactly one missing check.',
      'The rule: know how many bytes arrived (n), and **check before every read that enough remain**. That test is a **bounds check**. First check that the fixed header fits (n >= 7). Then check every length field against what is left (len <= n - 7). Reject the message if either check fails.',
    ],
    terms: [
      { term: 'Parsing / deserialization', meaning: 'Read values back out of bytes, checking that the bytes are well formed.' },
      { term: 'Untrusted input', meaning: 'Data from outside the program (network, files) that may be malformed or malicious.' },
      { term: 'Bounds check', meaning: 'A test that a read stays within the bytes that actually arrived.' },
      { term: 'Truncated message', meaning: 'A message cut short: fewer bytes arrived than its format or its length field says.' },
    ],
    lab: { id: 'm11-packet', caption: 'The field table is a parse of the bytes. Add a VLAN tag and watch every IPv4 offset move by 4: why must a parser read the EtherType before it knows where the IP header starts?' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Wire format: type(1) seq(4) len(2), then len bytes of payload
uint16_t get_u16(const uint8_t *p) { return (uint16_t)(p[0] << 8 | p[1]); }
uint32_t get_u32(const uint8_t *p) {
    return (uint32_t)p[0] << 24 | (uint32_t)p[1] << 16 | (uint32_t)p[2] << 8 | p[3];
}

void parse(const uint8_t *buf, int n) {
    if (n < 7) { printf("%d bytes: too short for the header\\n", n); return; }
    uint32_t seq = get_u32(buf + 1);
    uint16_t len = get_u16(buf + 5);
    if (len > n - 7) { printf("%d bytes: len %u but only %d payload bytes\\n", n, len, n - 7); return; }
    printf("%d bytes: type %u, seq 0x%08x, payload %u bytes\\n", n, buf[0], (unsigned)seq, len);
}

int main(void) {
    uint8_t ok[10]  = {0x02, 0x01, 0x02, 0x03, 0x04, 0x00, 0x03, 'a', 'b', 'c'};
    uint8_t lie[10] = {0x02, 0x01, 0x02, 0x03, 0x04, 0x01, 0x2c, 'a', 'b', 'c'};
    parse(ok, 10);
    parse(ok, 5);        // truncated in transit
    parse(lie, 10);      // the length field claims 300 bytes
    return 0;
}
`, note: 'The format from part 1 now carries a payload of len bytes after the header. parse() gets the buffer and n, the number of bytes that arrived. Three cases: a good message (3 payload bytes); the same bytes cut to 5, refused before any field is read; and a message whose len field says 300 while only 3 payload bytes arrived, refused before the payload is touched.' },
    internals: [
      '**Cursor.** A parser for a longer format keeps a cursor (the current offset) and the bytes remaining. Every read first checks `remaining >= size`, then reads and advances both.',
      '**Cross-check.** Fields inside the data are checked against what arrived (an IPv4 IHL of 15 means a 60-byte header: did at least 60 bytes arrive?) and against each other (IPv4 total length must be at least the header length).',
      '**Overflow.** Write each check so it cannot overflow. `len > n - 7` is safe here because n >= 7 was checked first and the values are small ints. A check like `off + len > n` in a narrow unsigned type can wrap around to a small number and pass when it should fail. Comparing len with the remaining count avoids that.',
      '**Overlay.** System headers describe real protocol headers (`struct iphdr`, `struct udphdr` in Linux and glibc). Kernel code often overlays them on a packet buffer: those structs are designed without padding, and the kernel controls alignment and builds with -fno-strict-aliasing. Portable code reads field by field or memcpy\'s into a local variable. Fuzzers such as AFL and libFuzzer feed random bytes to parsers to find missing checks.',
    ],
    experiments: [
      'Example 1: get_u16 on the bytes 01 2c returns 0x01 << 8 | 0x2c = 0x012c = 300. Reading them in the other order would give 0x2c01 = 11265.',
      'Example 2: `parse(ok, 7)` passes the header check (7 >= 7) but fails the length check. len is 3 and n - 7 is 0, so it prints "len 3 but only 0 payload bytes".',
      'Example 3: an IPv4 packet arrives with 10 bytes, and its IHL field says 15 (60 bytes). The parser must drop it as malformed: the header claims 50 more bytes than arrived.',
      'In the program, call `parse(ok, 0)` and `parse(lie, 7)`. Predict which check refuses each, then run.',
    ],
    debug: {
      brief: 'Only 10 bytes arrived (n = 10): a 7-byte header and the 3 payload bytes "abc". The length field says 6. This function prints `payload: 61 62 63 00 00 00`, three bytes that never arrived. Here they are leftover zeros in a larger buffer; in a real receive buffer they could be another packet\'s data, or past the end of the buffer.',
      code: `#include <stdio.h>
#include <stdint.h>

// Wire format: type(1) seq(4) len(2), then len bytes of payload
void print_payload(const uint8_t *buf, int n) {
    if (n < 7) { printf("too short\\n"); return; }
    int len = buf[5] << 8 | buf[6];
    printf("payload:");
    for (int i = 0; i < len; i++) printf(" %02x", buf[7 + i]);
    printf("\\n");
}

int main(void) {
    uint8_t buf[16] = {0x02, 0x01, 0x02, 0x03, 0x04, 0x00, 0x06, 'a', 'b', 'c'};
    int n = 10;                      // 10 bytes arrived
    print_payload(buf, n);
    return 0;
}
`,
      hint: 'The header check uses n. Does anything compare len with n?',
      rootCause: 'The function checks that the header fits, then trusts the length field from the data. len (6) is never compared with the 3 payload bytes that arrived (n - 7), so the loop reads buf[10] to buf[12], which hold no received data. With a large enough len it would read past the end of the array: undefined behaviour and a classic security hole.',
      fix: 'Reject the message before using len: `if (len > n - 7) { printf("bad length\\n"); return; }`.',
    },
    quiz: [
      { q: 'A parser receives 10 bytes and the IPv4 IHL says 15 (60 bytes). What should it do?', options: ['Treat the packet as malformed and drop it', 'Read 60 bytes anyway', 'Assume a 20-byte header', 'Use the total length field instead'], answer: 0, explain: 'The header claims more bytes than arrived; reading them would go past the data.' },
      { q: 'What does get_u32 return for the bytes 00 00 01 00?', options: ['256', '65536', '1', '16777216'], answer: 0, explain: '0x00 << 24 | 0x00 << 16 | 0x01 << 8 | 0x00 = 0x100 = 256.' },
      { q: 'In the program, what does parse(ok, 6) print?', options: ['6 bytes: too short for the header', '6 bytes: len 3 but only -1 payload bytes', '6 bytes: type 2, seq 0x01020304, payload 3 bytes', 'Nothing'], answer: 0, explain: '6 < 7, so the first check refuses it before any field is read.' },
    ],
    practical: { task: 'A message in this format arrives with n = 12 bytes in total. What is the largest len value the parser accepts?', accept: ['5'], hint: 'The payload is what is left after the 7-byte header.', explain: '12 - 7 = 5 payload bytes arrived, so len may be at most 5.' },
  }),
];
