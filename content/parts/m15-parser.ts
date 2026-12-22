import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-parser split into two parts: parse the headers into a header vector, then match-action on its fields.
// Programs are user-space C models of the hardware (the simulator runs them).
export const parts: Lesson[] = [
  L({
    id: 'm15-parser.1', title: 'Parse fields',
    summary: 'A switch parser is a state machine. It walks the headers one by one and copies their fields into a header vector.',
    prerequisites: ['m15-arch', 'm1-ethertype'],
    intro: [
      "A packet arrives as plain bytes. Before any table can use it, the **parser** must find the headers in it, one after another: Ethernet first, then maybe an 802.1Q VLAN tag, then IPv4 or IPv6, then TCP or UDP. **Each header says what comes next**: the **EtherType** after the MAC addresses, the **protocol** field in IPv4, the **Next Header** field in IPv6.",
      "So the parser is a **state machine**, and its states and transitions form the **parse graph**. In each state it reads one header, copies out some fields (to **extract** them), and uses one field to choose the next state. In the program each state is one pass of a loop that also moves an offset past the header it just read.",
      "The output is the **header vector**: a fixed set of slots such as VLAN ID, EtherType, IP version, protocol, TTL and the L4 ports. A **valid bit** per header says whether that header was found. Later stages never look at the raw bytes again; they read the slots. In the program the header vector is a struct.",
      "Lengths can depend on the packet. The Ethernet header is 14 bytes and a VLAN tag adds 4. The IPv6 fixed header is always 40 bytes (RFC 8200). The IPv4 header is **IHL** × 4 bytes (RFC 791), so the parser must read IHL before it knows where TCP or UDP starts.",
    ],
    terms: [
      { term: 'Parser', meaning: 'The first stage of a switch pipeline: it finds the headers in the packet bytes and extracts their fields.' },
      { term: 'Parse graph', meaning: 'The parser\'s states and the transitions between them, chosen by header fields (EtherType, IP protocol...).' },
      { term: 'Extract', meaning: 'Copy a header\'s fields from the packet bytes into the header vector.' },
      { term: 'Header vector', meaning: 'The fixed set of extracted fields (and valid bits) that every later stage reads instead of the raw bytes.' },
      { term: 'Valid bit', meaning: 'A flag in the header vector saying a header was present (for example, "IPv4 valid").' },
      { term: 'IHL', meaning: 'Internet header length: the low 4 bits of IPv4\'s first byte, the header length in 32-bit words (5 = 20 bytes, more with options).' },
    ],
    lab: { id: 'm15-switch', props: { preset: 'bgp' }, caption: 'A VLAN-tagged BGP packet. At the Parser step, look at the bytes: Ethernet (blue), the 802.1Q tag (orange), IPv4 (teal) and the TCP ports (purple), and the parser states parse_ethernet → parse_vlan → parse_ipv4 → parse_tcp.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// A user-space model of a hardware parser: a state machine over the frame bytes
// that fills a header vector (a struct of extracted fields).
enum { ETH, VLAN, IPV4, IPV6, L4, DONE };
const char *name[] = {"ethernet", "vlan", "ipv4", "ipv6", "l4"};
struct hv { int vid, etype, ipver, proto, ttl, sport, dport; };

uint8_t f[64] = {
    2,0,0,0,0,0xaa, 2,0,0,0,0,1,                    // dst MAC, src MAC
    0x81,0x00, 0x60,0x14, 0x08,0x00,                // 802.1Q tag (VID 20), EtherType IPv4
    0x45,0,0,40, 0,0,0x40,0, 64,6,0,0,              // IPv4: IHL 5, TTL 64, protocol 6 (TCP)
    10,0,20,254, 10,0,20,1,                         // source and destination address
    0xc0,0x00, 0x00,0xb3                            // TCP ports 49152 -> 179
};

int rd16(int o) { return (f[o] << 8) | f[o + 1]; }
int by_etype(int t) { return t == 0x8100 ? VLAN : t == 0x0800 ? IPV4 : t == 0x86dd ? IPV6 : DONE; }
int by_proto(int p) { return p == 6 || p == 17 ? L4 : DONE; }   // TCP or UDP

int main(void) {
    struct hv h = {-1, 0, 0, -1, -1, -1, -1};
    int off = 0, st = ETH;
    while (st != DONE) {
        printf("parse_%s at offset %d\\n", name[st], off);
        if (st == ETH)       { h.etype = rd16(12); off = 14; st = by_etype(h.etype); }
        else if (st == VLAN) { h.vid = rd16(off) & 0x0fff; h.etype = rd16(off + 2); off += 4; st = by_etype(h.etype); }
        else if (st == IPV4) { h.ipver = 4; h.ttl = f[off + 8]; h.proto = f[off + 9]; off += (f[off] & 0x0f) * 4; st = by_proto(h.proto); }
        else if (st == IPV6) { h.ipver = 6; h.proto = f[off + 6]; h.ttl = f[off + 7]; off += 40; st = by_proto(h.proto); }
        else                 { h.sport = rd16(off); h.dport = rd16(off + 2); st = DONE; }
    }
    printf("vid=%d etype=0x%04x ipv%d proto=%d ttl=%d ports %d -> %d\\n",
           h.vid, h.etype, h.ipver, h.proto, h.ttl, h.sport, h.dport);
    return 0;
}
`, note: 'A user-space model of a hardware parser. Each pass of the while loop is one parser state: it prints the state and the offset where that header starts, extracts fields into the struct h, and picks the next state from a field (by_etype after Ethernet and the VLAN tag, by_proto after IPv4 or IPv6). Watch off jump 0 → 14 → 18 → 38: 14 bytes of Ethernet, 4 of tag, and IHL × 4 = 20 bytes of IPv4. The -1 values in h mean "not found".' },
    internals: [
      "**Lookup.** Hardware parsers are usually a **TCAM-driven state machine**. The current state and a few bytes at the current offset form a lookup key. The matching entry says which fields to extract, how far to advance and which state is next. Several bytes are processed per clock.",
      "**Limits.** A parser has a maximum depth (how far into the packet it can look), a maximum number of headers, and only the header types it was built or programmed for. A packet it cannot fully understand is still forwarded using what was parsed, or sent to the CPU, or dropped. Which one depends on the chip and its configuration.",
      "**Deeper headers.** Tunnels (VXLAN, GRE, MPLS) add more headers to walk, and IPv6 can chain **extension headers** between the fixed header and TCP/UDP, each with its own Next Header field. The model stops (state DONE) when the IPv4 protocol or IPv6 Next Header is not 6 (TCP) or 17 (UDP). So an IPv6 packet with an extension header would leave the ports unparsed.",
      "**P4.** Details (optional): P4 is a language that describes exactly this: parser states and transitions, then tables. A P4-16 parser state looks like this (not runnable here):\n```\nstate parse_ethernet {\n    packet.extract(hdr.ethernet);\n    transition select(hdr.ethernet.etherType) {\n        0x8100: parse_vlan;\n        0x0800: parse_ipv4;\n        default: accept;\n    }\n}\n```\nAt the end of the pipeline a **deparser** does the reverse: it writes the valid headers from the header vector back in order in front of the unchanged payload.",
    ],
    experiments: [
      'Example 1: frame bytes 12–13 are `0x81,0x00`, so parse_ethernet chooses parse_vlan. The tag\'s 2-byte TCI is `0x60,0x14`, and `0x6014 & 0x0fff` = 0x014 = 20, so vid = 20 (the top 3 bits, 3, are the PCP priority). The real EtherType, 0x0800, follows at bytes 16–17.',
      'Example 2: change bytes 12–13 to `0x08,0x06` (ARP). by_etype returns DONE, so only parse_ethernet runs, and the program prints vid=-1 etype=0x0806 ipv0 proto=-1 ttl=-1 ports -1 -> -1. The model has no ARP state, so nothing more is extracted.',
      'Example 3: change the first IPv4 byte from 0x45 to 0x46 (IHL 6, a 24-byte header). parse_l4 now starts at offset 42 instead of 38. The frame has no option bytes, so the ports read as 0 -> 0. The parser follows IHL, so the TCP header must really be 4 bytes later.',
      'For an untagged IPv6 frame (EtherType 0x86DD at bytes 12–13), parse_ipv6 starts at offset 14. It reads Next Header at byte 6 and Hop Limit at byte 7 of its header, and parse_l4 starts at 14 + 40 = 54.',
    ],
    debug: {
      brief: 'A trap rule for BGP (TCP port 179) works for most packets but misses packets that carry the IPv4 Router Alert option (RFC 2113). Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// An IPv4 packet WITH 4 bytes of options (IHL = 6), then TCP ports 49152 -> 179.
uint8_t ip[28] = {
    0x46,0x00,0x00,0x30, 0x00,0x00,0x40,0x00, 0x40,0x06,0x00,0x00,
    0x0a,0x00,0x14,0xfe, 0x0a,0x00,0x14,0x01,
    0x94,0x04,0x00,0x00,                    // option: Router Alert
    0xc0,0x00, 0x00,0xb3                    // TCP source and destination ports
};

int main(void) {
    int l4 = 20;                            // "the IPv4 header is 20 bytes"
    int dport = (ip[l4 + 2] << 8) | ip[l4 + 3];
    printf("IHL field: %d words, dport read as %d\\n", ip[0] & 0x0f, dport);
    printf("BGP trap %s\\n", dport == 179 ? "matches" : "does not match");
    return 0;
}
`,
      hint: 'Where does the TCP header start when the IPv4 header has options?',
      rootCause: 'The code assumes the IPv4 header is always 20 bytes. This packet has IHL = 6 (24 bytes), so bytes 22–23 are the end of the option, not the TCP destination port, and the port reads as 0.',
      fix: 'Compute the offset from the packet: int l4 = (ip[0] & 0x0f) * 4; then read dport at l4 + 2. The parser in the program does the same with off += (f[off] & 0x0f) * 4.',
    },
    quiz: [
      { q: 'An Ethernet frame has EtherType 0x8100. What does the parser do next?', options: ['Parse a 4-byte VLAN tag, then read the real EtherType', 'Parse an IPv4 header', 'Parse an ARP header', 'Stop: 0x8100 is invalid'], answer: 0, explain: '0x8100 is the 802.1Q tag type: a 2-byte TCI follows, then the inner EtherType.' },
      { q: 'An IPv4 header starts with byte 0x45. Where does the TCP header start, counted from the start of the IPv4 header?', options: ['At byte 20', 'At byte 5', 'At byte 4', 'At byte 45'], answer: 0, explain: 'IHL is the low nibble: 5 words × 4 = 20 bytes.' },
      { q: 'An untagged frame has EtherType 0x86DD. At which offset from the start of the frame does the UDP header begin (no IPv6 extension headers)?', options: ['54', '34', '38', '58'], answer: 0, explain: '14 bytes of Ethernet plus the 40-byte IPv6 fixed header. 34 would be an untagged IPv4 header without options.' },
      { q: 'Why does the parser need a state machine instead of fixed offsets?', options: ['Which header comes next, and where it starts, depends on fields in earlier headers', 'Because the payload is encrypted', 'Because every header has the same length', 'Because the CPU must approve each header'], answer: 0, explain: 'EtherType, a VLAN tag, IHL and the protocol field all change what follows and where.' },
    ],
    practical: { task: 'An IPv4 header has IHL = 7. How many bytes long is it?', accept: ['28', '28 bytes'], hint: 'IHL counts 32-bit words.', explain: '7 × 4 = 28 bytes: 20 bytes of fixed header plus 8 bytes of options.' },
  }),

  L({
    id: 'm15-parser.2', title: 'Match action',
    summary: 'A match-action table looks up a key built from header-vector fields and runs the matching entry\'s action. On a miss it runs the default action.',
    prerequisites: ['m15-parser.1'],
    intro: [
      "After the parser, the pipeline is a row of tables. Each **match-action table** is a lookup followed by an action. It has a **key** (some header-vector fields), a **match kind** (how the key is compared), a set of actions and a **default action** for when nothing matches. An **action** is forward to a port, drop, send to the CPU, set a field, or count.",
      "A table entry reads \"if the key equals this, run that action with these parameters\". The parameters, such as the output port, are the entry's **action data**. In the program each entry is a struct (protocol, destination port, action, port), and the key is the (protocol, destination port) pair from the header vector of part 1. **No match is not an error: the default action runs.**",
      "Three match kinds are common. **Exact**: every key bit must be equal. **Longest prefix match (LPM)**: the entry with the longest matching prefix wins, as in IP routing. **Ternary**: each entry has a value and a mask, so some bits are \"don't care\", and a priority decides between several matches. The program uses exact match. The next lesson shows how each kind is stored in hardware.",
    ],
    terms: [
      { term: 'Match-action table', meaning: 'A pipeline stage that looks up a key and runs the action of the matching entry.' },
      { term: 'Key', meaning: 'The header-vector fields a table looks up, such as (VLAN, dst MAC) or (protocol, dst port).' },
      { term: 'Match kind', meaning: 'How a key is compared: exact (all bits equal), LPM (longest prefix), ternary (value/mask with priority).' },
      { term: 'Action', meaning: 'What the matching entry does: set the output port, drop, send to CPU, modify a field, count.' },
      { term: 'Action data', meaning: 'The parameters stored in an entry for its action, such as the output port.' },
      { term: 'Default action', meaning: 'The action a table runs when no entry matches (a miss).' },
    ],
    program: { code: `#include <stdio.h>

// A user-space model of one match-action table. Key: (IP protocol, L4 destination port),
// exact match. Each entry holds an action and its parameter; a miss runs the default action.
enum { FORWARD, TRAP, DROP };
const char *act_name[] = {"forward", "trap to CPU", "drop"};

struct entry { int proto, dport, action, port; };
struct entry table[3] = {
    {6, 179, TRAP, 0},       // TCP 179 (BGP)
    {17, 53, FORWARD, 7},    // UDP 53 (DNS): forward to port 7
    {6, 23, DROP, 0},        // TCP 23 (telnet)
};
struct entry miss = {0, 0, FORWARD, 1};   // default action: forward to port 1

struct entry *apply(int proto, int dport) {
    for (int i = 0; i < 3; i++)
        if (table[i].proto == proto && table[i].dport == dport) return &table[i];
    return &miss;
}

int main(void) {
    int key[4][2] = {{6, 179}, {17, 53}, {6, 80}, {17, 179}};   // from the header vector
    for (int i = 0; i < 4; i++) {
        struct entry *e = apply(key[i][0], key[i][1]);
        printf("proto %d dport %d: %s", key[i][0], key[i][1], act_name[e->action]);
        if (e->action == FORWARD) printf(" port %d", e->port);
        printf("%s\\n", e == &miss ? " (miss, default action)" : "");
    }
    return 0;
}
`, note: 'A user-space model of one exact-match table. apply compares both key fields of every entry and returns the entry that matches, or the separate miss entry holding the default action. Watch the last key, (17, 179): port 179 is in the table, but only for protocol 6, so UDP 179 is a miss.' },
    internals: [
      "**Build the key.** In hardware the stage's crossbar assembles the key from header-vector slots.",
      "**Lookup.** The key is looked up in one memory access, not a loop. The result is the **index** of the matching entry, and that index addresses the action data, stored in SRAM next to the match memory.",
      "**Act.** The action is a small set of operations that the stage's action unit applies to the header vector and to the packet's **metadata** (output port, drop flag, queue).",
      "**Next table.** Tables are applied in a fixed order (the control flow), and a later table can use what an earlier one decided. In P4-16 a table is declared with `key = { hdr.ipv4.protocol : exact; }`, a list of `actions` and a `default_action`.",
    ],
    experiments: [
      'Example 1: key (6, 179) equals entry 0 in both fields, so apply returns &table[0] and the program prints "trap to CPU". No port is printed, because a trap uses no output port.',
      'Example 2: key (6, 80) equals no entry, so apply returns &miss and the program prints "forward port 1 (miss, default action)". A miss is not an error. For many tables it is the most common result.',
      'Example 3: add an entry {6, 80, DROP, 0} to the table (and make it 4 entries, with the loop bound 4). Key (6, 80) now prints "drop" without "(miss, default action)". The packet is the same; only the new entry changed its action.',
    ],
    debug: {
      brief: 'TCP port 80 is not in this table, so it should get the default action (forward), but it is trapped to the CPU like BGP. Step it.',
      code: `#include <stdio.h>

// Match-action table: (protocol, dport) -> action. 0 = trap to CPU, 1 = forward, 2 = drop.
// Expected: TCP 80 is not in the table, so it should be forwarded (the default action).
int t_proto[3]  = {6, 17, 6};
int t_dport[3]  = {179, 53, 23};
int t_action[3] = {0, 1, 2};
const char *name[3] = {"trap to CPU", "forward", "drop"};

int lookup(int proto, int dport) {
    int hit = 0;
    for (int i = 0; i < 3; i++)
        if (t_proto[i] == proto && t_dport[i] == dport) hit = i;
    return t_action[hit];
}

int main(void) {
    printf("TCP 179: %s\\n", name[lookup(6, 179)]);
    printf("TCP 80:  %s\\n", name[lookup(6, 80)]);
    return 0;
}
`,
      hint: 'What does lookup return when the loop finds nothing?',
      rootCause: 'hit starts at 0, which is a real entry (the BGP trap). On a miss it stays 0, so every unknown packet runs entry 0\'s action. The code has no way to say "no entry matched".',
      fix: 'Start with int hit = -1; and after the loop return hit < 0 ? 1 : t_action[hit]; (1 = forward, the default action).',
    },
    quiz: [
      { q: 'A table has no entry for the key. What runs?', options: ['The table\'s default action', 'Nothing: the packet is always dropped', 'The first entry', 'The CPU computes a new entry before continuing'], answer: 0, explain: 'Every table has a default (miss) action, which may be "do nothing", forward, drop or send to CPU.' },
      { q: 'In the program, what does key (17, 179) print?', options: ['forward port 1 (miss, default action)', 'trap to CPU', 'drop', 'forward port 7'], answer: 0, explain: 'The key is (protocol, port). Entry 0 has protocol 6, so UDP 179 matches nothing.' },
      { q: 'Which match kind fits a MAC address table?', options: ['Exact', 'Ternary', 'Longest prefix', 'Range'], answer: 0, explain: 'A MAC address either equals the key or it does not: exact match.' },
      { q: 'What is action data?', options: ['The parameters stored in an entry for its action, such as the output port', 'The packet payload', 'The key fields', 'The list of parser states'], answer: 0, explain: 'One action ("forward") can be shared by many entries, each with its own port in its action data.' },
    ],
    practical: { task: 'In the program, change the default action to struct entry miss = {0, 0, DROP, 0};. What action does key (6, 80) get now? Type one word.', accept: ['drop'], hint: 'Key (6, 80) is still a miss.', explain: 'A miss runs the default action, which is now drop: "proto 6 dport 80: drop (miss, default action)".' },
    revisitedIn: ['m15-tables', 'm15-lab'],
  }),
];
