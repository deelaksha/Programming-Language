import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

// m11-byteorder split into 3 one-idea lessons: network order, 16-bit conversion, 32-bit conversion.
// The simulator has no htons/htonl, so the programs write the swaps by hand (my_htons, my_htonl), which is
// what glibc's functions do on x86-64; the library names are taught in the text. All programs are simulated.
export const parts: Lesson[] = [
  L({
    id: 'm11-byteorder.1', title: 'Network order',
    summary: 'Every multi-byte header field travels big-endian, highest byte first. x86-64 stores values little-endian.',
    prerequisites: ['m1-endian', 'm11-sockets'],
    intro: [
      'A 16-bit port or a 32-bit IPv4 address takes several bytes, and CPUs disagree about their order in memory (lesson m1-endian). x86-64 and most ARM systems are **little-endian**: the lowest byte is stored first.',
      'Network protocols fix one order for every field on the wire: **big-endian**, highest byte first. This is **network byte order**. Port 8080 = 0x1f90 is sent as the bytes 1f 90. The address 192.0.2.1 = 0xc0000201 is sent as c0 00 02 01.',
      'The CPU\'s own order is **host byte order**. On x86-64 it is the opposite of network order, so a value copied straight from memory to the wire arrives with its bytes reversed. To see the bytes of any variable, read it through an `unsigned char *` pointer, one byte at a time.',
      '**Single bytes have no order.** A TTL, a protocol number, a flags byte or a MAC address (an array of 6 bytes) looks the same everywhere. Byte order only matters for values of two or more bytes.',
    ],
    terms: [
      { term: 'Network byte order', meaning: 'Big-endian: the most significant byte is sent first. Used by IP, TCP, UDP and most protocols.' },
      { term: 'Host byte order', meaning: 'The CPU\'s own order in memory: little-endian on x86-64.' },
      { term: 'Little-endian', meaning: 'The least significant byte is stored at the lowest address.' },
      { term: 'Big-endian', meaning: 'The most significant byte is stored at the lowest address.' },
    ],
    lab: { id: 'endian', caption: 'Type 1F90 (port 8080) with size 2, then C0000201 (192.0.2.1) with size 4, and compare the little-endian bytes in memory with the big-endian bytes on the wire.' },
    program: { note: 'mem looks at the 4 bytes of ip as they sit in memory: on x86-64 the lowest byte, 01, comes first. wire is built with shifts: byte i is the value shifted right by 24, 16, 8, 0 bits, so the highest byte, c0, comes first. Shifts work on the value, not on memory, so this loop gives network order on every CPU. The last line compares the first bytes.', code: String.raw`#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint32_t ip = 0xc0000201;                    // 192.0.2.1
    const unsigned char *mem = (const unsigned char *)&ip;
    printf("in memory:");                        // the CPU's own order
    for (int i = 0; i < 4; i++) printf(" %02x", mem[i]);
    printf("\n");

    unsigned char wire[4];                       // network order: highest byte first
    for (int i = 0; i < 4; i++) wire[i] = (unsigned char)(ip >> (24 - 8 * i));
    printf("on the wire:");
    for (int i = 0; i < 4; i++) printf(" %02x", wire[i]);
    printf("\n");
    printf("this CPU is %s-endian\n", mem[0] == wire[0] ? "big" : "little");
    return 0;
}` },
    internals: [
      '**Look at the bytes.** Reading any object through an `unsigned char *` (or `uint8_t *`) is allowed in C: character types may look at the bytes of anything. That is how the program shows the in-memory order without undefined behaviour.',
      '**Build with shifts.** Building bytes with shifts (`(unsigned char)(v >> 24)` and so on) does not depend on the CPU, because a shift works on the number, not on how it is stored. Code written this way never needs to know the host order.',
      '**Check the spec (optional).** Not every format is big-endian. USB descriptors, for example, store their multi-byte fields little-endian, so always check the specification of the format you parse.',
    ],
    experiments: [
      'Example 1: `uint16_t port = 8080;` is 0x1f90. In memory on x86-64 its bytes are `90 1f`. On the wire they must be `1f 90`.',
      'Example 2: `uint32_t ip = 0xc0000201;` (192.0.2.1) is `01 02 00 c0` in memory on x86-64 and `c0 00 02 01` on the wire: the same four bytes in reverse.',
      'Example 3: the IPv4 EtherType 0x0800 is sent as `08 00`. A little-endian CPU reading those bytes straight sees 0x0008. That is why a parser that forgets the order does not recognise IPv4 at all.',
    ],
    debug: {
      brief: 'The program should print 192.0.2.1 in network order, c0 00 02 01, but it prints 01 02 00 c0.',
      code: String.raw`#include <stdio.h>
#include <stdint.h>

int main(void) {
    uint32_t ip = 0xc0000201;                    // 192.0.2.1
    unsigned char wire[4];
    for (int i = 0; i < 4; i++) wire[i] = (unsigned char)(ip >> (8 * i));
    printf("on the wire:");
    for (int i = 0; i < 4; i++) printf(" %02x", wire[i]);
    printf("\n");
    return 0;
}`,
      hint: 'Which byte does i = 0 pick out of ip?',
      rootCause: 'ip >> (8 * i) with i = 0 takes the lowest byte first, so the loop writes little-endian order. Network order needs the highest byte first.',
      fix: 'wire[i] = (unsigned char)(ip >> (24 - 8 * i));',
    },
    quiz: [
      { q: 'In which order do IP, TCP and UDP send multi-byte fields?', options: ['Little-endian', 'Big-endian (highest byte first)', 'The sender\'s host order', 'It depends on the field'], answer: 1, explain: 'Network byte order is big-endian for every field.' },
      { q: 'On x86-64 Linux with gcc, `uint16_t v = 0x1234;` What is the first byte of v in memory?', options: ['0x12', '0x34', '0x00', '0x1234'], answer: 1, explain: 'x86-64 is little-endian: the low byte 0x34 is stored first.' },
      { q: 'Which of these fields needs no byte-order conversion?', options: ['The TCP destination port', 'The IPv4 total length', 'The IPv4 TTL (one byte)', 'The TCP sequence number'], answer: 2, explain: 'A single byte has no order. The other three are 16- or 32-bit fields.' },
      { q: 'What does this print on x86-64 Linux with gcc?', code: `uint32_t x = 0x0a0b0c0d;\nunsigned char *b = (unsigned char *)&x;\nprintf("%02x\\n", b[0]);`, options: ['0a', '0d', '0b', '00'], answer: 1, explain: 'Little-endian: the lowest byte, 0x0d, is at the lowest address.' },
    ],
    practical: { task: 'Port 443 = 0x01BB. Type, in hex, the two bytes that appear on the wire, first byte first (e.g. "aa bb").', accept: ['01 bb', '01bb', '0x01 0xbb', '0x01bb'], hint: 'Network order is big-endian.', explain: 'The high byte 0x01 goes first, then 0xbb.' },
  }),

  L({
    id: 'm11-byteorder.2', title: '16-bit conversion',
    summary: 'htons and ntohs convert 16-bit values such as ports between host and network order. On x86-64 both swap the two bytes.',
    prerequisites: ['m11-byteorder.1'],
    intro: [
      'The C library has conversion functions in `<arpa/inet.h>`. For 16-bit values there are two. **htons** (**h**ost **to** **n**etwork, **s**hort) goes onto the wire; **ntohs** (network to host) comes off it. Use htons on a value you are about to put into a header, and ntohs on a value you just took out of one.',
      'On a little-endian CPU both swap the two bytes. On a big-endian CPU both return the value unchanged. **Code that always calls them is correct on both kinds of CPU.**',
      'The socket API stores ports in network order, in the **sin_port** field: `addr.sin_port = htons(8080);` before `bind()` or `connect()`, and `ntohs(addr.sin_port)` to get a number you can print or compare.',
      'The in-browser simulator has no htons, so the program writes the swap by hand as my_htons and my_ntohs. They do exactly what glibc\'s functions do on x86-64.',
    ],
    terms: [
      { term: 'htons', meaning: 'Host to network, 16 bits: swaps the bytes on a little-endian CPU, does nothing on a big-endian one.' },
      { term: 'ntohs', meaning: 'Network to host, 16 bits: the same swap, named for the other direction.' },
      { term: 'sin_port', meaning: 'The port field of struct sockaddr_in. It holds the port in network order.' },
    ],
    program: { note: 'my_htons(8080) is 0x901f as a number, and in memory its bytes are 1f 90: exactly the wire order. The second half copies the destination port bytes 00 35 out of a received header with memcpy: the raw value is 0x3500 = 13568 on x86-64, and after my_ntohs it is 53.', code: String.raw`#include <stdio.h>
#include <stdint.h>
#include <string.h>

// What htons and ntohs do on a little-endian CPU: swap the two bytes.
uint16_t my_htons(uint16_t x) { return (uint16_t)((x << 8) | (x >> 8)); }
uint16_t my_ntohs(uint16_t x) { return (uint16_t)((x << 8) | (x >> 8)); }

int main(void) {
    uint16_t port = 8080;                        // 0x1f90
    uint16_t n = my_htons(port);                 // the value as it must sit in a header
    unsigned char *b = (unsigned char *)&n;
    printf("htons(8080) = 0x%04x, bytes in memory: %02x %02x\n", n, b[0], b[1]);

    unsigned char udp[4] = {0xc3, 0x50, 0x00, 0x35};   // ports from a received header
    uint16_t dport;
    memcpy(&dport, udp + 2, 2);                  // still in network order
    printf("raw: %u, after ntohs: %u\n", dport, my_ntohs(dport));
    return 0;
}` },
    internals: [
      '**Swap.** A 16-bit swap is `(x << 8) | (x >> 8)`, cast back to uint16_t: the low byte moves up, the high byte moves down. glibc builds htons on `__bswap_16`.',
      '**Compile.** Without optimization gcc calls the library function. With -O2 it inlines it as a single rotate instruction (`rolw $8, %ax`, gcc 13.3 on x86-64), so converting costs almost nothing.',
      '**Twice is a bug.** htons and ntohs do the same swap, so applying either twice gives the original value back. That makes converting **twice** easy to miss: the value goes on the wire in host order, and a little-endian peer that also forgets ntohs sees the right number.',
      '**Read safely.** Two safe ways to read a 16-bit field from bytes: `p[0] << 8 | p[1]` (works on every CPU, no conversion needed), or `memcpy(&v, p, 2); v = ntohs(v);`. Casting `*(uint16_t *)p` is wrong: the pointer may be misaligned and it breaks C\'s aliasing rules, so it is undefined behaviour.',
    ],
    experiments: [
      'Example 1: `htons(0x1234)` on x86-64 is 0x3412, and `htons(80)` is 20480 (0x5000). The numbers look odd, but the bytes in memory are 12 34 and 00 50: network order.',
      'Example 2: `ntohs(htons(8080))` is 8080: the two swaps cancel. `htons(htons(8080))` is also 8080 as a number, so its bytes in memory are back in host order, 90 1f: wrong for the wire.',
      'Example 3: `htons(0x0101)` is 0x0101. Both bytes are equal, so swapping changes nothing. Test values like 1, 0 or 257 hide a missing conversion; test with a port like 8080 instead.',
    ],
    debug: {
      brief: 'A program puts port 8080 into a header, but the peer reads port 36895.',
      code: String.raw`#include <stdio.h>
#include <stdint.h>
#include <string.h>

uint16_t my_htons(uint16_t x) { return (uint16_t)((x << 8) | (x >> 8)); }

// stores a port into a 2-byte header field, in network order
void set_port(unsigned char *field, uint16_t port) {
    uint16_t n = my_htons(port);
    memcpy(field, &n, 2);
}

int main(void) {
    unsigned char hdr[2];
    set_port(hdr, my_htons(8080));             // the caller converts as well
    printf("bytes on the wire: %02x %02x\n", hdr[0], hdr[1]);
    printf("the peer reads port %d\n", hdr[0] << 8 | hdr[1]);
    return 0;
}`,
      hint: 'Count the swaps between 8080 and the bytes in hdr.',
      rootCause: 'The port is converted twice: once by the caller and once inside set_port. Two swaps cancel, so hdr holds 8080 in host order, 90 1f, and the peer reads 0x901f = 36895.',
      fix: 'Convert in exactly one place: set_port(hdr, 8080); A function should say in its name or comment whether it takes host or network order.',
    },
    quiz: [
      { q: 'On x86-64 Linux, what is htons(0x1234)?', options: ['0x1234', '0x3412', '0x2143', '0x4321'], answer: 1, explain: 'On a little-endian CPU htons swaps the two bytes.' },
      { q: 'A program prints port 36895 where 8080 was expected. What happened?', options: ['Integer overflow', 'A conversion was missing or applied twice', 'The port was negative', 'The kernel chose another port'], answer: 1, explain: '8080 = 0x1f90; with its bytes swapped it is 0x901f = 36895.' },
      { q: 'On x86-64 Linux, what is htons(htons(8080))?', options: ['8080', '36895', '0', '20480'], answer: 0, explain: 'Two swaps cancel. The number looks right, but its bytes are in host order, wrong for a header.' },
      { q: 'Which line correctly sets the port of a struct sockaddr_in to 8080?', options: ['addr.sin_port = 8080;', 'addr.sin_port = htons(8080);', 'addr.sin_port = ntohl(8080);', 'addr.sin_port = htons(htons(8080));'], answer: 1, explain: 'sin_port holds network order, so convert the 16-bit host value once with htons.' },
    ],
    practical: { task: 'On x86-64, a port read from a header without ntohs shows as 13568. Which port was it? Type the number.', accept: ['53'], hint: '13568 = 0x3500. Swap the bytes.', explain: '0x3500 swapped is 0x0035 = 53, the DNS port.' },
  }),

  L({
    id: 'm11-byteorder.3', title: '32-bit conversion',
    summary: 'htonl and ntohl convert 32-bit values such as IPv4 addresses. On x86-64 they reverse all four bytes.',
    prerequisites: ['m11-byteorder.2'],
    intro: [
      'For 32-bit values the functions are **htonl** and **ntohl**. The **l** stands for "long", from the days when long was 32 bits. On x86-64 Linux long is 64 bits, but these functions still take and return `uint32_t`.',
      'On a little-endian CPU they reverse all four bytes: byte 0 swaps with byte 3, byte 1 with byte 2. Use them for IPv4 addresses held as numbers and for 32-bit header fields such as TCP sequence and acknowledgment numbers.',
      'The socket API keeps IPv4 addresses in network order, in the **s_addr** field of `struct in_addr`. `addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);` stores 127.0.0.1 correctly: **INADDR_LOOPBACK** is in host order. A missing conversion shows as an address that reads backwards: 192.168.1.10 becomes 10.1.168.192.',
      '**Match the function to the width of the field: htons for 16 bits, htonl for 32 bits.** The wrong one does not just swap wrongly. It can throw away half the value.',
    ],
    terms: [
      { term: 'htonl', meaning: 'Host to network, 32 bits: reverses the four bytes on a little-endian CPU.' },
      { term: 'ntohl', meaning: 'Network to host, 32 bits: the same reversal.' },
      { term: 's_addr', meaning: 'The 32-bit IPv4 address inside struct in_addr, kept in network order.' },
      { term: 'INADDR_LOOPBACK', meaning: 'The constant 0x7f000001 (127.0.0.1) in host order. It needs htonl.' },
    ],
    program: { note: 'my_htonl moves each of the four bytes to the mirror position with shifts and masks. The bytes of the result in memory are c0 a8 01 0a: 192.168.1.10 in network order. Swapping again gives the address back; printing the converted value as if it were in host order shows the reversed address.', code: String.raw`#include <stdio.h>
#include <stdint.h>

// What htonl and ntohl do on a little-endian CPU: reverse the four bytes.
uint32_t my_htonl(uint32_t x) {
    return (x << 24) | ((x << 8) & 0x00ff0000u) | ((x >> 8) & 0x0000ff00u) | (x >> 24);
}

void print_ip(const char *label, uint32_t a) {
    printf("%s %u.%u.%u.%u\n", label, a >> 24, (a >> 16) & 255, (a >> 8) & 255, a & 255);
}

int main(void) {
    uint32_t ip = 0xc0a8010a;                    // 192.168.1.10 in host order
    uint32_t n = my_htonl(ip);                   // ready for s_addr or a header
    const unsigned char *b = (const unsigned char *)&n;
    printf("htonl: 0x%08x, bytes in memory: %02x %02x %02x %02x\n", n, b[0], b[1], b[2], b[3]);
    print_ip("converted back:", my_htonl(n));    // ntohl is the same swap
    print_ip("forgot ntohl:  ", n);
    return 0;
}` },
    internals: [
      '**Compile.** glibc builds htonl on `__bswap_32`. With -O2 gcc compiles it to one `bswap` instruction on x86-64.',
      '**64 bits.** There is no standard htonll. glibc\'s `<endian.h>` has `htobe64` and `be64toh` (and 16- and 32-bit versions), which POSIX.1-2024 also standardizes.',
      '**Wrong width.** Passing a 32-bit value to htons converts it to uint16_t first: the upper 16 bits are lost before any swap. With a constant argument gcc warns (-Woverflow). With a variable it says nothing unless you add -Wconversion.',
      '**When to convert.** Some values are often kept in network order on purpose: an IPv4 address in s_addr can be copied from packet to socket without conversion. Convert only when you need the number: to print it, compare it with a host-order constant, or do arithmetic such as applying a subnet mask.',
    ],
    experiments: [
      'Example 1: `htonl(0xc0a8010a)` (192.168.1.10) on x86-64 is 0x0a01a8c0, and its bytes in memory are c0 a8 01 0a: network order.',
      'Example 2: `htonl(INADDR_LOOPBACK)` turns 0x7f000001 into 0x0100007f, bytes 7f 00 00 01 in memory. Without htonl the bytes would be 01 00 00 7f, and the socket would use 1.0.0.127.',
      'Example 3: `ntohl(htonl(x))` is x for every x, because the four-byte reversal undoes itself.',
    ],
    debug: {
      brief: 'The program should send 192.168.1.10 and read it back unchanged, but it prints 1.10.0.0.',
      code: String.raw`#include <stdio.h>
#include <stdint.h>

uint16_t my_htons(uint16_t x) { return (uint16_t)((x << 8) | (x >> 8)); }
uint32_t my_htonl(uint32_t x) {
    return (x << 24) | ((x << 8) & 0x00ff0000u) | ((x >> 8) & 0x0000ff00u) | (x >> 24);
}

int main(void) {
    uint32_t ip = 0xc0a8010a;                    // 192.168.1.10
    uint32_t n = my_htons(ip);                   // convert to network order
    uint32_t back = my_htonl(n);
    printf("sent and read back: %u.%u.%u.%u\n", back >> 24, (back >> 16) & 255, (back >> 8) & 255, back & 255);
    return 0;
}`,
      hint: 'my_htons takes a uint16_t. What is left of 0xc0a8010a when it is converted to 16 bits?',
      rootCause: 'A 16-bit conversion was used on a 32-bit value. The argument is cut to its low 16 bits, 0x010a, which my_htons swaps to 0x0a01; the 192.168 half is gone. Reading it back with my_htonl gives 0x010a0000 = 1.10.0.0. gcc -Wall says nothing here; -Wconversion warns "conversion from uint32_t to uint16_t may change value".',
      fix: 'uint32_t n = my_htonl(ip); (with the library: htonl for 32-bit values, htons only for 16-bit ones).',
    },
    quiz: [
      { q: 'On x86-64 Linux, what is htonl(0x0a000001)?', options: ['0x0a000001', '0x0100000a', '0x00010a00', '0x000a0100'], answer: 1, explain: 'The four bytes 0a 00 00 01 are reversed: 0x0100000a.' },
      { q: 'An IPv4 address prints as 10.1.168.192 where 192.168.1.10 was expected. What happened?', options: ['The subnet mask was wrong', 'A 32-bit conversion was missing (or done twice)', 'htons was used instead of htonl', 'The address overflowed'], answer: 1, explain: 'All four bytes are reversed, which is exactly one htonl/ntohl too few or too many.' },
      { q: 'On x86-64 Linux, what does htons(ip) do when ip is a uint32_t holding 0xc0a8010a?', options: ['Reverses all four bytes', 'Keeps only the low 16 bits, 0x010a, and swaps them to 0x0a01', 'Returns ip unchanged', 'Does not compile'], answer: 1, explain: 'htons takes a uint16_t: the value is cut to 0x010a before the swap.' },
      { q: 'Which function converts a TCP sequence number read from a header to host order?', options: ['ntohs', 'ntohl', 'htons', 'None: it is one byte'], answer: 1, explain: 'Sequence numbers are 32 bits and you are reading from the network: ntohl.' },
    ],
    practical: { task: 'On x86-64, a program prints an address as 1.0.0.127 where 127.0.0.1 was meant. Which function call is missing? Type its name.', accept: ['htonl', 'ntohl', 'htonl()', 'ntohl()'], hint: 'The address is 32 bits.', explain: 'The four bytes are reversed, so one 32-bit conversion is missing: htonl when storing, or ntohl when reading back.' },
  }),
];
