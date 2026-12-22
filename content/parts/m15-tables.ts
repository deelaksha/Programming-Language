import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 15, status: 'ready' });

// m15-tables split into two parts: exact match in SRAM (hashing), then ternary match in TCAM.
// Programs are user-space C models of the memories (the simulator runs them).
export const parts: Lesson[] = [
  L({
    id: 'm15-tables.1', title: 'SRAM',
    summary: 'An exact-match table lives in SRAM. The key is hashed to a bucket, and the keys stored in that bucket are compared with the search key.',
    prerequisites: ['m15-parser', 'm7-hash'],
    intro: [
      "Every match-action table lives in on-chip memory. The most common kind is **SRAM** (static RAM): ordinary fast memory that returns the word stored at the address you give it. SRAM is read by address, not by content. So to find a key such as an IPv4 host address, the chip **hashes** the key into a bucket address and compares the key stored there with the one it is looking for. That is an **exact match** table: the hash tables of Module 7, built in hardware.",
      "Different keys can hash to the same **bucket**: a **hash collision**. Hardware gives each bucket several **ways** (slots), so a bucket with 2 ways can hold 2 colliding keys. When every way of a bucket is used, a new key that hashes there cannot be stored, even if other buckets are empty.",
      "The hash only says where to look. **A hit needs the stored key to equal the search key in every bit.** That comparison is what makes the table exact. A key that is not found is a miss, and the table's default action runs.",
    ],
    terms: [
      { term: 'SRAM', meaning: 'Static random-access memory: fast on-chip memory read by address. Holds hash tables, counters and action data.' },
      { term: 'Exact match', meaning: 'The stored key must equal the search key in every bit. Built with hashing in SRAM.' },
      { term: 'Bucket', meaning: 'The group of slots a key\'s hash points to.' },
      { term: 'Way', meaning: 'One slot in a bucket. A bucket with 2 ways can hold 2 keys that hash to it.' },
      { term: 'Hash collision', meaning: 'Two different keys hashing to the same bucket.' },
    ],
    program: { code: `#include <stdio.h>
#include <stdint.h>

// A user-space model of an exact-match table in SRAM: 4 buckets x 2 ways.
// Key: an IPv4 host address. Action data: a next-hop index.
#define BUCKETS 4
#define WAYS 2
uint32_t key[BUCKETS][WAYS];
int data[BUCKETS][WAYS], used[BUCKETS][WAYS];

int hash(uint32_t k) { return (int)((k * 2654435761u) >> 30); }   // top 2 bits: 0..3

void insert(uint32_t k, int nh) {
    int b = hash(k);
    for (int w = 0; w < WAYS; w++)
        if (!used[b][w]) {
            key[b][w] = k; data[b][w] = nh; used[b][w] = 1;
            printf("insert 10.0.1.%u -> bucket %d way %d\\n", k & 0xff, b, w);
            return;
        }
    printf("insert 10.0.1.%u -> bucket %d FULL, not stored\\n", k & 0xff, b);
}

int lookup(uint32_t k) {
    int b = hash(k);
    for (int w = 0; w < WAYS; w++)
        if (used[b][w] && key[b][w] == k) return data[b][w];   // compare the whole key
    return -1;                                                   // miss
}

int main(void) {
    uint32_t net = 0x0a000100;                                   // 10.0.1.0
    insert(net + 1, 11); insert(net + 2, 12); insert(net + 4, 14); insert(net + 9, 19);
    printf("lookup 10.0.1.4 -> %d\\n", lookup(net + 4));
    printf("lookup 10.0.1.9 -> %d\\n", lookup(net + 9));
    printf("lookup 10.0.1.12 -> %d\\n", lookup(net + 12));
    return 0;
}
`, note: 'A user-space model of an SRAM exact-match table with 4 buckets × 2 ways. The hash is deterministic: the same key always lands in the same bucket. Watch 10.0.1.1, 10.0.1.4 and 10.0.1.9 all hash to bucket 2: the first two fill its two ways, the third is refused although buckets 0 and 3 are empty. 10.0.1.12 also hashes to bucket 2, is compared with both stored keys, and misses.' },
    internals: [
      "**Hash.** Real exact-match tables use the same idea with more of everything: many thousands of buckets, often 4 or more ways per bucket, and often two or more hash functions (cuckoo-style). A new key then has several candidate buckets, and existing keys can be moved to make room. An insert can still fail before the table is 100% full. Vendor datasheets quote capacities that assume typical key distributions.",
      "**Store.** Tables whose keys never need wildcards are exact match: the MAC address table (VLAN, MAC), host routes (/32 IPv4, /128 IPv6) and neighbor entries. The entry's action data (port, next-hop index, MAC) sits in SRAM too, either in the same word as the key or at an address derived from the entry's position.",
      "**Lookup.** A lookup reads one bucket (all ways in parallel) and compares the full keys. It takes a fixed time no matter how full the table is. That fixed time is what a pipeline stage needs: one lookup per packet per clock.",
    ],
    experiments: [
      'Example 1: hash(10.0.1.1) and hash(10.0.1.4) are both 2: a collision. The first insert takes bucket 2 way 0, the second takes way 1. Both can be found, because lookup compares the full key in each way.',
      'Example 2: 10.0.1.9 also hashes to bucket 2, which is full. The program prints "bucket 2 FULL, not stored", and later lookup(10.0.1.9) returns -1. The table holds 3 keys in 8 slots and still refuses an insert.',
      'Example 3: change WAYS to 3. Now 10.0.1.9 is stored in bucket 2 way 2, and its lookup returns 19. More ways per bucket means fewer refused inserts for the same number of buckets.',
    ],
    debug: {
      brief: 'Only 10.0.1.1 was installed, yet a lookup of 10.0.1.4, which was never installed, returns next hop 11. Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// Exact-match table, 4 buckets, one entry each. 10.0.1.1 was installed with next hop 11.
uint32_t key[4];
int data[4], used[4];

int hash(uint32_t k) { return (int)((k * 2654435761u) >> 30); }

int lookup(uint32_t k) {
    int b = hash(k);
    return used[b] ? data[b] : -1;
}

int main(void) {
    uint32_t a = 0x0a000101, b = 0x0a000104;      // 10.0.1.1 and 10.0.1.4
    int s = hash(a);
    key[s] = a; data[s] = 11; used[s] = 1;
    printf("10.0.1.1 -> %d\\n", lookup(a));
    printf("10.0.1.4 -> %d (never installed)\\n", lookup(b));
    return 0;
}
`,
      hint: 'After finding the bucket, what does lookup compare?',
      rootCause: 'lookup returns whatever is stored in the bucket the key hashes to, without comparing the stored key. 10.0.1.4 hashes to the same bucket as 10.0.1.1, so it gets 10.0.1.1\'s action data. The hash only chooses the bucket.',
      fix: 'Compare the full key: return used[b] && key[b] == k ? data[b] : -1;',
    },
    quiz: [
      { q: 'Why must an exact-match lookup compare the stored key after hashing?', options: ['Different keys can hash to the same bucket', 'The hash changes on every lookup', 'SRAM forgets keys', 'To find the longest prefix'], answer: 0, explain: 'A hash maps many possible keys to few buckets, so the bucket alone does not identify the key.' },
      { q: 'A table has 4 buckets × 2 ways and holds 3 keys. Can the next insert fail?', options: ['Yes, if its bucket already holds 2 keys', 'No, 5 slots are free', 'Only if all 8 slots are used', 'No, hardware tables never refuse inserts'], answer: 0, explain: 'Free slots in other buckets do not help: a key can only go in the bucket its hash selects.' },
      { q: 'Why are MAC tables usually SRAM hash tables?', options: ['MAC lookups are exact, and SRAM is cheap per entry in area and power', 'SRAM is searched by content', 'Hashing gives priorities', 'MAC addresses need don\'t-care bits'], answer: 0, explain: 'No wildcards are needed, so exact match in SRAM gives many entries for little silicon.' },
      { q: 'In the program, what does lookup(10.0.1.12) return?', options: ['-1', '14', '11', '12'], answer: 0, explain: '10.0.1.12 hashes to bucket 2, but neither way holds it, so it is a miss.' },
    ],
    practical: { task: 'An exact-match table has 1024 buckets with 4 ways each. At most how many entries can it hold?', accept: ['4096'], hint: 'Buckets × ways.', explain: '1024 × 4 = 4096, if no bucket overflows first.' },
  }),

  L({
    id: 'm15-tables.2', title: 'TCAM',
    summary: 'A TCAM compares the key with every value/mask row at once. The highest-priority (first) matching row wins.',
    prerequisites: ['m15-tables.1'],
    intro: [
      "Exact match cannot say \"every key that starts with 1010\" or \"TCP to port 23 from anywhere\". For that the chip uses a **TCAM**, ternary content-addressable memory. Each row stores a **value / mask** pair. A 1 in the mask means \"compare this bit\". A 0 means **don't care (x)**. **A key matches a row if (key & mask) == (value & mask).**",
      "You give a TCAM the key, and every row compares itself to it **at the same time**. Several rows can match. A **priority encoder** returns the lowest-numbered matching row, so row order is **priority**: software puts the highest-priority rule in row 0 and a catch-all with mask 0 last. The winning row number then addresses the action data in SRAM.",
      "TCAM is expensive. Each bit needs more transistors than an SRAM bit, and every search activates every row, so it costs much more area and power per entry. Chips therefore have a lot of SRAM and little TCAM. They use TCAM only for tables that need don't-care bits: ACLs, traps, parser rules and often routes.",
    ],
    terms: [
      { term: 'TCAM', meaning: 'Ternary content-addressable memory: searched by content, every row compares to the key in parallel, bits can be 0, 1 or don\'t care.' },
      { term: 'Value / mask', meaning: 'The two words of a ternary row. A key matches if (key & mask) == (value & mask).' },
      { term: "Don't care (x)", meaning: 'A bit whose mask bit is 0: it matches both 0 and 1.' },
      { term: 'Priority encoder', meaning: 'Circuit that outputs the index of the first (lowest-numbered) matching row.' },
      { term: 'Priority', meaning: 'Which rule wins when several match. In a TCAM, row order sets it.' },
    ],
    lab: { id: 'm15-tcam', caption: 'Flip bits of the key and edit the patterns. Each step compares the key with one TCAM row (in hardware all rows compare in the same cycle). Red ✕ marks a cared-about bit that differs. The last step shows the priority encoder choosing the lowest matching row.' },
    program: { code: `#include <stdio.h>
#include <stdint.h>

// A user-space model of a TCAM. Each row: value, mask (1 = compare this bit, 0 = don't care).
// Rows are stored in priority order, so the first matching row wins (the priority encoder).
// The row number then addresses the action data in SRAM.
#define ROWS 4
uint8_t value[ROWS] = {0xAC, 0xA0, 0x80, 0x00};   // 10101100, 1010xxxx, 1xxxxxxx, xxxxxxxx
uint8_t mask[ROWS]  = {0xFF, 0xF0, 0x80, 0x00};
int prio[ROWS]      = {40, 30, 20, 0};            // highest first
const char *action[ROWS] = {"trap", "drop", "count", "forward"};

int tcam(uint8_t k) {
    for (int r = 0; r < ROWS; r++)                 // hardware compares all rows at once
        if ((k & mask[r]) == (value[r] & mask[r]))
            return r;                              // lowest matching row wins
    return -1;
}

int main(void) {
    uint8_t keys[4] = {0xAC, 0xA5, 0xC3, 0x13};
    for (int i = 0; i < 4; i++) {
        int r = tcam(keys[i]);
        printf("key 0x%02X -> row %d (prio %d): %s\\n", keys[i], r, prio[r], action[r]);
    }
    return 0;
}
`, note: 'A user-space model of a TCAM with 4 rows stored highest priority first. tcam returns the first row whose cared-about bits equal the value; in hardware all rows compare at once and the priority encoder picks the lowest index. Watch 0xAC: it matches all four rows, and row 0 wins. 0x13 matches only the catch-all row 3.' },
    internals: [
      "**Compare.** A TCAM cell stores a value bit and a mask bit and has comparison transistors. All cells in a row share a **match line** that stays charged only if every cared-about bit agrees. A search precharges all match lines and lets the mismatching ones discharge. That parallel discharge is why a search takes one cycle, and why it costs power in proportion to the table size.",
      "**Update.** Priority by position makes updates costly. Inserting a high-priority rule into a full region can mean moving other rows down, one write each, while the table stays correct for traffic in the meantime. Vendor software leaves free gaps between priority groups to make this cheap. SAI exposes an ACL entry's priority as a number (SAI_ACL_ENTRY_ATTR_PRIORITY, within the switch's minimum and maximum ACL entry priority) and leaves the row placement to the vendor's implementation.",
      "**LPM.** Longest prefix match can be done in a TCAM. Store each prefix as value/mask with the mask covering the prefix length, sorted longest first, and the priority encoder returns the longest match. Chips also do LPM algorithmically in SRAM (tries, or hash tables per prefix length), and many combine both.",
      "**Share.** Table sizes are shared resources. Chips often let you choose a profile that trades, for example, more routes for fewer ACL entries.",
    ],
    experiments: [
      'Example 1: key 0xA5 (10100101). Row 0 (10101100, all bits compared) fails. Row 1 (1010xxxx) matches, and so do rows 2 and 3. tcam returns row 1, so the program prints "row 1 (prio 30): drop".',
      'Example 2: a classic mistake is setting mask bits that should be don\'t care. Change row 1\'s mask from 0xF0 to 0xFF. Now it matches only 0xA0 exactly, and key 0xA5 falls through to row 2 and prints "count" instead of "drop".',
      'Example 3: compare without masking the value, (k & mask[r]) == value[r], and set row 1\'s value to 0xAC (copied from a sample key). (0xAC & 0xF0) = 0xA0, which never equals 0xAC, so row 1 matches nothing. Mask both sides, or store values with their don\'t-care bits cleared.',
    ],
    debug: {
      brief: 'Keys 0xA0–0xAF must be denied, but 0xA7 is permitted. The rules were written to the TCAM in the order they were added. Step it.',
      code: `#include <stdio.h>
#include <stdint.h>

// ACL in a TCAM, rows written in the order the rules were added:
// first a catch-all "permit", then "deny 1010xxxx". Keys 0xA0-0xAF must be denied.
uint8_t value[2] = {0x00, 0xA0};
uint8_t mask[2]  = {0x00, 0xF0};
const char *action[2] = {"permit", "deny"};

int tcam(uint8_t k) {
    for (int r = 0; r < 2; r++)
        if ((k & mask[r]) == (value[r] & mask[r])) return r;
    return -1;
}

int main(void) {
    uint8_t keys[2] = {0xA7, 0x31};
    for (int i = 0; i < 2; i++)
        printf("key 0x%02X -> row %d: %s\\n", keys[i], tcam(keys[i]), action[tcam(keys[i])]);
    return 0;
}
`,
      hint: 'Both rows match 0xA7. Which row does the priority encoder return?',
      rootCause: 'The catch-all permit (mask 0x00 matches every key) sits in row 0, above the specific deny. The first matching row always wins, so every key is permitted and the deny in row 1 is never reached: the priority order is inverted.',
      fix: 'Store rows by priority, most specific first: value {0xA0, 0x00}, mask {0xF0, 0x00}, action {"deny", "permit"}. 0xA7 then hits row 0 (deny) and 0x31 hits row 1 (permit).',
    },
    quiz: [
      { q: 'TCAM row value 1100xxxx. Which key matches?', options: ['11001111', '11011111', '10001111', '01001111'], answer: 0, explain: 'The top four bits must be 1100; the low four are don\'t care.' },
      { q: 'Rows 2, 5 and 7 of a TCAM match the key. Which row does the TCAM return?', options: ['Row 2', 'Row 7', 'All three, and the CPU picks', 'Row 5, the middle'], answer: 0, explain: 'The priority encoder returns the lowest matching index; software placed the highest-priority rule there.' },
      { q: 'How many exact keys does the ternary pattern 1x0x1xxx stand for?', options: ['16', '4', '8', '32'], answer: 0, explain: 'Four don\'t-care bits: 2⁴ = 16 combinations.' },
      { q: 'In the program, which row does key 0xAF hit?', options: ['Row 1 (drop)', 'Row 0 (trap)', 'Row 2 (count)', 'Row 3 (forward)'], answer: 0, explain: '0xAF is not exactly 0xAC, so row 0 fails; its top four bits are 1010, so row 1 is the first match.' },
    ],
    practical: { task: 'Write the 8-bit ternary pattern (0, 1, x) that matches exactly the keys whose top bit is 0.', accept: ['0xxxxxxx'], hint: 'Only bit 7 is compared.', explain: 'Mask 0x80, value 0x00: 0xxxxxxx.' },
    revisitedIn: ['m15-acl', 'm15-l3'],
  }),
];
