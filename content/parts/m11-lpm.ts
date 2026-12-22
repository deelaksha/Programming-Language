import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 11, status: 'ready' });

// m11-lpm split into 2 one-idea lessons: does one route match (mask, AND, compare; the /0 mask without
// shifting by 32), then which of the matching routes wins (longest prefix). Both programs are simulated.
// Part 1's debug is the shift-by-32 UB: gcc 13.3 -O0 prints 0 for the /0 match, -O2 prints 1, UBSan
// reports "shift exponent 32 is too large", and the simulator warns about it.
export const parts: Lesson[] = [
  L({
    id: 'm11-lpm.1', title: 'Match a prefix',
    summary: 'A destination matches a route prefix/len when its top len bits equal the prefix: (dst & mask(len)) == prefix.',
    prerequisites: ['m11-ip'],
    intro: [
      'A **router** forwards IP packets between networks. For each packet it looks up the destination address in its **routing table**, a list of **routes**. Each route is a prefix such as 10.1.0.0/16 plus what to do with matching packets: usually "send to **next hop** 10.0.0.2", or "deliver directly on eth1" for a network the router is attached to.',
      '**A route prefix/len matches when the destination\'s first len bits equal the prefix\'s.** In C that is the subnet AND: build a mask with the top len bits set, AND it with the destination, and compare: `(dst & mask(len)) == prefix`. 10.1.2.3 matches 10.1.0.0/16 because 10.1.2.3 & 255.255.0.0 = 10.1.0.0.',
      'Two lengths are special. A /32 route matches exactly one address: a **host route**. A /0 route has a mask of 0, so every address matches: 0.0.0.0/0 is the **default route**. Building the /0 mask needs care in C, as the program shows.',
    ],
    terms: [
      { term: 'Router', meaning: 'A layer-3 device that forwards packets between networks based on the destination IP address.' },
      { term: 'Routing table', meaning: 'The list of routes a router uses to forward packets.' },
      { term: 'Route', meaning: 'A prefix plus a next hop, an outgoing interface, or both.' },
      { term: 'Next hop', meaning: 'The neighbouring router a packet is handed to.' },
      { term: 'Default route', meaning: '0.0.0.0/0: a mask of 0 bits, so it matches every destination.' },
      { term: 'Host route', meaning: 'A /32 route: it matches one address only.' },
    ],
    lab: { id: 'm11-route', props: { mode: 'subnet' }, caption: 'Type 10.1.2.3/24, then 10.1.2.3/16 and 10.1.2.3/0, and watch the mask and the network address. The network address is the prefix that 10.1.2.3 matches at that length.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// Mask with the top len bits set. len 0 is special: shifting a 32-bit value by 32 is undefined.
uint32_t mask(int len) { return len == 0 ? 0 : 0xFFFFFFFFu << (32 - len); }

uint32_t ip(int a, int b, int c, int d) {
    return (uint32_t)a << 24 | (uint32_t)b << 16 | (uint32_t)c << 8 | (uint32_t)d;
}

int matches(uint32_t dst, uint32_t prefix, int len) { return (dst & mask(len)) == prefix; }

int main(void) {
    uint32_t dst = ip(10, 1, 2, 3);
    printf("/0 mask 0x%08x, /8 mask 0x%08x, /32 mask 0x%08x\\n", mask(0), mask(8), mask(32));
    printf("10.1.2.3 in 10.1.2.0/24?  %s\\n", matches(dst, ip(10, 1, 2, 0), 24) ? "yes" : "no");
    printf("10.1.2.3 in 10.1.0.0/16?  %s\\n", matches(dst, ip(10, 1, 0, 0), 16) ? "yes" : "no");
    printf("10.1.2.3 in 10.2.0.0/16?  %s\\n", matches(dst, ip(10, 2, 0, 0), 16) ? "yes" : "no");
    printf("10.1.2.3 in 0.0.0.0/0?    %s\\n", matches(dst, 0, 0) ? "yes" : "no");
    return 0;
}
`, note: 'ip() packs four address bytes into one uint32_t, first byte highest. mask(len) shifts an all-ones value left by 32 - len, which leaves len one-bits at the top; for len 0 it returns 0 directly instead of shifting by 32. 10.1.2.3 matches the /24, the /16 and the /0, but not 10.2.0.0/16: its second byte is 1, not 2.' },
    internals: [
      '**Shift.** In C, shifting a value by a count greater than or equal to its width is undefined behaviour (C17 6.5.7). So `0xFFFFFFFFu << 32` is not 0: it may give anything.',
      '**CPU.** On x86-64 the shift instruction uses only the low 5 bits of the count. A shift by 32 at run time shifts by 0 and leaves 0xFFFFFFFF, but an optimizing compiler may compute something else. Testing len == 0 first (or shifting a 64-bit value) avoids the problem.',
      '**Normalize.** A route whose prefix has bits set below its length (10.1.2.3/16) never matches anything with this test, because dst & mask clears those bits. Routers normalize or reject such routes when they are added. The lab clears the extra bits and marks the route.',
      '**IPv6.** IPv6 uses the same idea with 128-bit addresses. C has no standard 128-bit integer, so IPv6 code compares the address byte by byte, or as two 64-bit halves.',
    ],
    experiments: [
      'Example 1: mask(24) = 0xFFFFFFFF << 8 = 0xFFFFFF00 (255.255.255.0). 10.1.2.3 & 0xFFFFFF00 = 10.1.2.0, so 10.1.2.3 matches 10.1.2.0/24 and does not match 10.1.3.0/24.',
      'Example 2: 10.0.0.0/8 and 10.64.0.0/10. 10.100.1.1 matches both. Its first byte is 10, and its second byte 100 = 0110 0100 starts with the bits 01, like 64 = 0100 0000. 10.200.0.1 matches only the /8: 200 = 1100 1000 starts with 11.',
      'Example 3: the default route. mask(0) = 0, so dst & 0 = 0 = 0.0.0.0 for every dst. Every address matches 0.0.0.0/0.',
      'In the program, add a line that checks 10.1.2.3 against the host route 10.1.2.3/32, and one against 10.1.2.4/32. Predict both answers, then run.',
    ],
    debug: {
      brief: 'mask() here leaves out the len == 0 case. 10.1.2.3 should match 0.0.0.0/0, but the program prints `in 0.0.0.0/0?   0` (gcc -O0 on x86-64). Built with gcc -O2 it printed 1. Why can the answer change with the optimization level?',
      code: `#include <stdio.h>
#include <stdint.h>

uint32_t mask(int len) { return 0xFFFFFFFFu << (32 - len); }

int matches(uint32_t dst, uint32_t prefix, int len) { return (dst & mask(len)) == prefix; }

int main(void) {
    uint32_t dst = 0x0a010203;                       // 10.1.2.3
    printf("in 10.1.2.0/24? %d\\n", matches(dst, 0x0a010200, 24));
    printf("in 0.0.0.0/0?   %d\\n", matches(dst, 0x00000000, 0));
    return 0;
}
`,
      hint: 'For len 0, what is the shift count, and how wide is the value being shifted?',
      rootCause: 'For len 0 the shift count is 32, the full width of an unsigned int: undefined behaviour in C. At -O0 the x86-64 shift instruction keeps only the low 5 bits of the count, shifts by 0, and the mask is 0xFFFFFFFF, so only 0.0.0.0 itself would match the default route. At -O2 gcc computes the result differently. The simulator warns about the shift, and gcc -fsanitize=undefined reports "shift exponent 32 is too large for 32-bit type \'unsigned int\'".',
      fix: 'Handle /0 without shifting: `return len == 0 ? 0 : 0xFFFFFFFFu << (32 - len);`.',
    },
    quiz: [
      { q: 'What is mask(20) as a dotted-decimal netmask?', options: ['255.255.240.0', '255.255.255.240', '255.255.0.0', '255.240.0.0'], answer: 0, explain: '20 one-bits: 8 + 8 + 4, so the third byte is 1111 0000 = 240.' },
      { q: 'What is the value of `0xFFFFFFFFu << n` when n is 32 and unsigned int is 32 bits?', options: ['Undefined: the shift count equals the width', '0', '0xFFFFFFFF', '1'], answer: 0, explain: 'A shift by the type\'s width or more is undefined behaviour in C, whatever a particular CPU happens to do.' },
      { q: 'Does 172.31.0.1 match 172.16.0.0/12?', options: ['Yes', 'No: only 172.16.x.x matches', 'No: /12 is not a valid length', 'Only if there is no default route'], answer: 0, explain: '/12 keeps the top 4 bits of the second byte. 16 = 0001 0000 and 31 = 0001 1111 share them, so 172.16.0.0/12 covers 172.16.0.0 to 172.31.255.255.' },
      { q: 'Which destinations match 0.0.0.0/0?', options: ['Every address', 'Only 0.0.0.0', 'None', 'Only addresses with no other route'], answer: 0, explain: 'The mask is 0, so every address ANDed with it gives 0.0.0.0. (Whether the default route is the one used is the next lesson\'s question.)' },
    ],
    practical: { task: 'Routes 10.0.0.0/8 and 10.64.0.0/10. Does 10.100.1.1 match the /10? Answer yes or no.', accept: ['yes', 'y'], hint: '/10 keeps the top 2 bits of the second byte. 64 = 01xx xxxx.', explain: '100 = 0110 0100: its top two bits are 01, like 64, so 10.100.1.1 is in 10.64.0.0/10 (10.64.0.0 to 10.127.255.255).' },
  }),

  L({
    id: 'm11-lpm.2', title: 'Choose the longest match',
    summary: 'When several routes match, the router uses the one with the longest prefix: the most specific. The default route wins only when nothing else matches.',
    prerequisites: ['m11-lpm.1'],
    intro: [
      'Part 1 tested one route. A routing table usually holds several routes that match the same destination. 10.1.2.3 matches 10.1.2.0/24, 10.1.0.0/16, 10.0.0.0/8 and the default route 0.0.0.0/0.',
      'The rule is **longest prefix match** (LPM): **among the matching routes, the one with the most prefix bits wins**. It describes the destination most precisely, like a street address beating a city name. The default route has 0 bits, so it is used only when nothing else matches. If no route matches at all, the packet is dropped.',
      'The simplest correct implementation is a **linear scan**: check every route and remember the best match so far, replacing it whenever a longer one matches. The order of the table does not change the answer.',
      'Routes come from three places: a **connected** route covers an interface\'s own subnet, a **static** route is configured by hand, and a **dynamic route** is learned by a routing protocol. The table the router actually forwards with is the **FIB**.',
    ],
    terms: [
      { term: 'Longest prefix match (LPM)', meaning: 'Among all matching routes, choose the one with the longest prefix length.' },
      { term: 'Linear scan', meaning: 'Check every entry of a table, one after another.' },
      { term: 'FIB', meaning: 'Forwarding information base: the routing table a router actually uses to forward packets.' },
      { term: 'Connected / static / dynamic route', meaning: 'From an interface\'s own subnet / configured by hand / learned by a routing protocol.' },
    ],
    lab: { id: 'm11-route', props: { mode: 'lpm' }, caption: 'Look up 10.1.2.3, 10.1.9.9, 10.200.0.1 and 203.0.113.5 and step through the table. Then delete the default route and look up 203.0.113.5 again, or add a /32 host route for 10.1.2.3. Reorder the lines: does any answer change?' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

#define ROUTES 4
uint32_t prefix[ROUTES] = {0x00000000, 0x0a000000, 0x0a010000, 0x0a010200};
int plen[ROUTES]        = {0,          8,          16,         24};
const char *nexthop[ROUTES] = {"192.0.2.254 (default)", "10.255.0.1", "10.0.0.2", "eth1 (connected)"};

uint32_t mask(int len) { return len == 0 ? 0 : 0xFFFFFFFFu << (32 - len); }

// Linear longest-prefix match: check every route, keep the longest one that matches.
void route(int a, int b, int c, int d) {
    uint32_t dst = (uint32_t)a << 24 | (uint32_t)b << 16 | (uint32_t)c << 8 | (uint32_t)d;
    int best = -1;
    for (int i = 0; i < ROUTES; i++) {
        if ((dst & mask(plen[i])) == prefix[i] && (best < 0 || plen[i] > plen[best])) best = i;
    }
    printf("%d.%d.%d.%d -> ", a, b, c, d);
    if (best < 0) printf("no route\\n");
    else printf("/%d via %s\\n", plen[best], nexthop[best]);
}

int main(void) {
    route(10, 1, 2, 3);
    route(10, 1, 9, 9);
    route(10, 200, 0, 1);
    route(203, 0, 113, 5);
    return 0;
}
`, note: 'The same four routes as the lab: 0.0.0.0/0, 10.0.0.0/8, 10.1.0.0/16 and 10.1.2.0/24. Step one lookup and watch best: it starts at -1 (nothing yet), becomes the /0, then the /8, and so on, and changes only when a longer prefix matches. 10.1.2.3 ends at the /24, 10.1.9.9 at the /16, 10.200.0.1 at the /8 and 203.0.113.5 at the default.' },
    internals: [
      '**Scan.** A linear scan costs time proportional to the number of routes, for every packet. That is far too slow for an Internet routing table with around a million IPv4 routes.',
      '**Trie.** Software routers use tries instead: walk the destination bit by bit and remember the last node that held a route. The Linux kernel uses a level-compressed trie for IPv4 (net/ipv4/fib_trie.c); m7-trie builds the basic structure.',
      '**TCAM.** Switch ASICs often use TCAM (ternary content-addressable memory). Every entry has a value and a mask, and all entries are compared in parallel in one step. The entries are sorted with longer prefixes first, so the first hit is the longest match.',
      '**Select.** LPM only compares different prefix lengths. If two sources offer the same prefix (a static route and one from a routing protocol, say), the router chooses between them before the route enters the FIB. On Linux, `ip route` lists the table and `ip route get 10.1.2.3` shows the route a lookup picks.',
    ],
    experiments: [
      'Example 1: 10.1.9.9 matches 0.0.0.0/0, 10.0.0.0/8 and 10.1.0.0/16, but not 10.1.2.0/24 (its third byte is 9, not 2). The longest match is the /16, so it goes via 10.0.0.2.',
      'Example 2: add a host route 10.1.2.3/32. Now 10.1.2.3 matches five routes and the /32 wins. 10.1.2.4 does not match the /32, so it still uses the /24.',
      'Example 3: delete the default route. 203.0.113.5 now matches nothing, so the lookup finds no route and the packet is dropped. A router usually sends back an ICMP "destination unreachable".',
      'In the program, add a fifth route 10.1.2.128/25 (prefix 0x0a010280, length 25) and look up 10.1.2.200 and 10.1.2.3. Which one uses the /25?',
    ],
    debug: {
      brief: 'This lookup sends every destination to the default route, even 10.1.2.3, which has a /24 in the table. It prints `/0` for both lookups. Find the logic error.',
      code: `#include <stdio.h>
#include <stdint.h>

uint32_t prefix[4] = {0x00000000, 0x0a000000, 0x0a010000, 0x0a010200};
int plen[4] = {0, 8, 16, 24};

uint32_t mask(int len) { return len == 0 ? 0 : 0xFFFFFFFFu << (32 - len); }

int lookup(uint32_t dst) {
    for (int i = 0; i < 4; i++) {
        if ((dst & mask(plen[i])) == prefix[i]) return i;   // found a match
    }
    return -1;
}

int main(void) {
    printf("10.1.2.3 -> /%d\\n", plen[lookup(0x0a010203)]);
    printf("10.1.9.9 -> /%d\\n", plen[lookup(0x0a010909)]);
    return 0;
}
`,
      hint: 'The default route is first in the table. What does the loop do when it finds a match?',
      rootCause: 'It returns the first matching route instead of the longest. 0.0.0.0/0 matches every address and is checked first, so it always wins. The answer depends on the order of the table, which a correct LPM never does.',
      fix: 'Keep scanning and remember the best match: `if (match && (best < 0 || plen[i] > plen[best])) best = i;`, and return best after the loop. (Or sort the table longest prefix first; then the first match is correct, which is how a TCAM is organized.)',
    },
    quiz: [
      { q: 'Routes: 0.0.0.0/0, 172.16.0.0/12, 172.16.4.0/22. Which route does 172.16.5.9 use?', options: ['172.16.4.0/22', '0.0.0.0/0', '172.16.0.0/12', 'None'], answer: 0, explain: '172.16.5.9 is in 172.16.4.0 to 172.16.7.255, so the /22 matches, and it is the longest of the three matches.' },
      { q: 'Same table. Which route does 172.31.0.1 use?', options: ['172.16.0.0/12', '0.0.0.0/0', '172.16.4.0/22', 'None'], answer: 0, explain: '172.16.0.0/12 spans 172.16.0.0 to 172.31.255.255; the /22 does not match.' },
      { q: 'A table has no default route and nothing matches the destination. What happens to the packet?', options: ['It is dropped, and an ICMP destination unreachable may be sent back', 'It is flooded to every interface', 'It goes to the first route in the table', 'It is sent back to the previous router'], answer: 0, explain: 'No matching route means the router cannot forward it.' },
      { q: 'You move the default route from the first line of the table to the last. How do the program\'s lookups change?', options: ['They do not change', 'Every lookup now uses the default route', 'Only 203.0.113.5 changes', 'The program no longer finds any route'], answer: 0, explain: 'A linear LPM compares lengths, not positions, so the order of the table does not matter.' },
    ],
    practical: { task: 'With the program\'s four routes plus 10.1.2.128/25, which prefix length does 10.1.2.200 use? Type it as /N.', accept: ['/25', '25'], hint: '200 = 1100 1000: is its top bit set, like 128?', explain: '10.1.2.200 is in 10.1.2.128 to 10.1.2.255, so it matches the /25, longer than the /24.' },
  }),
];
