import { Lesson } from '../lib/lesson-types';

// Module 7, part B: hash tables, trees, heaps, tries.
const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

export const module7b: Lesson[] = [
  L({
    id: 'm7-hash', title: 'Hash tables with separate chaining',
    summary: 'A hash table turns a key into an array index and keeps colliding keys in a linked list per bucket. Lookups cost O(1) on average.',
    prerequisites: ['m7-slist', 'm7-complexity', 'm3-strings', 'm3-struct'],
    intro: [
      'A linked list or an unsorted array finds a key in O(n), a sorted array with binary search in O(log n). A **hash table** aims for O(1) on average. Like a filing cabinet sorted by the first letter of a surname, it goes straight to one drawer and looks only there. The **hash function** computes that drawer number from the key. This lesson uses a classic one for strings: start with `h = 0`, and for every byte `c` of the key compute `h = h * 31 + c`. Then `index = h % m` folds the large result into 0 … m−1, where m is the number of slots, called **buckets**. With `unsigned` arithmetic h wraps around modulo 2³² and is never negative.',
      'Different keys can land in the same bucket: a **collision**. With this hash, "ab" and "bC" both give 3105 (97·31 + 98 = 98·31 + 67). There are far more possible keys than buckets, so collisions cannot be avoided, only handled. **Separate chaining** makes every bucket the head of a linked list: all keys that map to bucket i live in chain i. Insert hashes the key and adds a node to that chain. Search hashes the key and walks only that chain. Delete unlinks the node from its chain.',
      'Speed depends on chain length. The **load factor** α = n / m (entries divided by buckets) is the average chain length. **Keep α below a limit (0.75 is common) and an operation touches about 1 + α nodes: O(1).** When an insert would push α past the limit, the table **resizes**: it allocates twice as many buckets and moves every entry, recomputing its index. That **rehashing** is needed because `h % m` changes when m changes. One resize costs O(n), but doubling makes resizes rare, so the cost averaged over all inserts (**amortized**) is still O(1).',
      'The worst case is still O(n). A poor hash function, or an attacker who picks colliding keys on purpose, can put every key in one bucket, and the table degenerates into one long linked list. Where this matters in practice: an Ethernet switch looks up the destination MAC address of every frame in its MAC address table, the **FDB** (forwarding database, Modules 13 and 15), to find the output port. The Linux bridge keeps its FDB in a kernel hash table, and switch chips use hash-based tables in hardware.',
    ],
    terms: [
      { term: 'Hash function', meaning: 'Turns a key into a number; equal keys must always give equal numbers.' },
      { term: 'Bucket', meaning: 'One slot of the table\'s array; with chaining, the head pointer of a linked list.' },
      { term: 'Collision', meaning: 'Two different keys mapping to the same bucket.' },
      { term: 'Separate chaining', meaning: 'Handle collisions by keeping a linked list (chain) of entries in each bucket.' },
      { term: 'Load factor (α)', meaning: 'Entries divided by buckets: the average chain length.' },
      { term: 'Rehashing', meaning: 'Moving every entry into a new, larger bucket array, recomputing h % m for the new m.' },
      { term: 'Amortized O(1)', meaning: 'Occasional expensive operations (a resize) spread over many cheap ones average out to constant time each.' },
      { term: 'FDB', meaning: 'Forwarding database: a switch\'s table from (VLAN, MAC address) to output port.' },
    ],
    lab: { id: 'hashtable', props: { mode: 'chain' }, caption: 'Type a key and choose insert, search or delete. The steps show h = h*31 + c computed one character at a time, then index = h % m, then the walk along that bucket\'s chain. The table starts with 8 buckets; an insert that would push the load factor above 0.75 doubles it to 16 with a stepped rehash. Watch the counters for entries, load factor and comparisons.' },
    program: { realOnly: true, note: 'Runs in Real mode (struct + malloc). Step into insert("bC"): hash returns 3105, the same as "ab", so it goes to bucket 1 and is pushed in front of "ab". In delete, pp points at the link that points at the entry (either table[i] itself or a node\'s next field), so the single line *pp = dead->next unlinks the first node of a chain and a middle node alike.', code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define NBUCKETS 8

// one entry in a bucket's chain
struct entry {
    char key[16];
    int value;
    struct entry *next;
};

struct entry *table[NBUCKETS];   // globals start as NULL: every bucket empty

// h = h*31 + c over the key's bytes (unsigned: wraps mod 2^32, never negative)
unsigned hash(const char *s) {
    unsigned h = 0;
    for (; *s; s++)
        h = h * 31 + (unsigned char)*s;
    return h;
}

void insert(const char *key, int value) {
    unsigned i = hash(key) % NBUCKETS;
    for (struct entry *e = table[i]; e; e = e->next)
        if (strcmp(e->key, key) == 0) { e->value = value; return; }  // update
    struct entry *e = malloc(sizeof *e);
    strcpy(e->key, key);
    e->value = value;
    e->next = table[i];          // push on the front of the chain
    table[i] = e;
}

struct entry *search(const char *key) {
    for (struct entry *e = table[hash(key) % NBUCKETS]; e; e = e->next)
        if (strcmp(e->key, key) == 0) return e;
    return NULL;
}

void delete(const char *key) {
    struct entry **pp = &table[hash(key) % NBUCKETS];
    while (*pp && strcmp((*pp)->key, key) != 0)
        pp = &(*pp)->next;       // pp points at the link that points at the entry
    if (*pp) {
        struct entry *dead = *pp;
        *pp = dead->next;        // unlink
        free(dead);
    }
}

int main(void) {
    insert("eth0", 10);
    insert("eth1", 11);
    insert("lo", 1);
    insert("ab", 100);
    insert("bC", 200);           // "ab" and "bC" collide: same hash 3105
    for (int i = 0; i < NBUCKETS; i++) {
        printf("bucket %d:", i);
        for (struct entry *e = table[i]; e; e = e->next)
            printf(" %s=%d", e->key, e->value);
        printf("\\n");
    }
    struct entry *e = search("bC");
    printf("search bC -> %d\\n", e ? e->value : -1);
    delete("ab");
    printf("after delete, ab %s\\n", search("ab") ? "found" : "missing");
    for (int i = 0; i < NBUCKETS; i++)   // free every chain
        while (table[i]) {
            struct entry *next = table[i]->next;
            free(table[i]);
            table[i] = next;
        }
    return 0;
}
` },
    internals: [
      '**Read bytes.** `(unsigned char)*s` matters: plain `char` is signed on x86-64 Linux, so bytes from 0x80 to 0xFF (for example the UTF-8 bytes of "é") would be read as negative numbers. Converting to `unsigned char` gives 0–255, and an `unsigned` accumulator wraps modulo 2³² instead of overflowing (signed overflow is undefined behavior).',
      '**Multiply.** Why 31? It is an odd multiplier, so earlier characters keep influencing the result, and `h * 31` is cheap: `(h << 5) - h`. Java\'s String.hashCode uses the same formula. Production tables use stronger functions (SipHash, xxHash, MurmurHash …); this one is chosen because you can follow it by hand.',
      '**Fold.** When m is a power of two, `h % m` keeps only the low bits of h (it equals `h & (m - 1)`). Doubling from 8 to 16 buckets adds one more bit, so during the rehash every entry either stays at index i or moves to i + 8. "eth1" (h = 3123640) is in bucket 0 of 8 and in bucket 8 of 16.',
      '**Walk.** An unsuccessful search walks a whole chain: α nodes on average. A successful one checks about 1 + α/2. After a doubling to 2m buckets, about 0.75·m more inserts happen before the next resize. So n inserts cost O(n) in total: amortized O(1) each.',
      '**Memory.** Each entry is its own malloc. Here sizeof(struct entry) is 32 bytes (16-byte key, 4-byte int, 4 bytes of padding, 8-byte pointer), plus the allocator\'s own header, and the nodes of one chain can be anywhere in the heap. Open addressing (next lesson) keeps all entries in one array instead.',
      '**Flooding.** If attackers can choose keys, they can force collisions and turn every operation into O(n). Many languages therefore use a keyed hash with a random secret per process, for example SipHash for Python strings and Rust\'s default HashMap.',
    ],
    experiments: [
      'In the lab, insert "ab" and then "bC": both land in the same bucket. Search each one and compare the comparison counts with the order of the chain on screen.',
      'In the lab, insert six different keys (load factor 6/8 = 0.75), then a seventh. Step through the resize: which entries kept their bucket number, and which moved to bucket number + 8?',
      'In the program, add insert("Aa", 1); and insert("BB", 2); before the printing loop. Predict their bucket first: both hash to 2112, and 2112 % 8 = 0.',
      'Change NBUCKETS to 1 and run. Every key is in one chain: the hash table has become a linked list with O(n) search.',
      'Call insert("eth0", 99) a second time. Check that the program updates the existing entry instead of adding a duplicate.',
      'Call delete("xyz"), a key that is not present, and step through it. The while loop stops when *pp becomes NULL, and nothing is freed.',
    ],
    debug: {
      brief: 'This program counts how many keys fall into each bucket. It works for the plain ASCII names, but stops with an error on the last key. Run it and read the bucket numbers it prints.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>

#define NBUCKETS 8

int count[NBUCKETS];             // how many keys landed in each bucket

int hash(const char *s) {
    int h = 0;
    for (; *s; s++)
        h = h * 31 + *s;
    return h % NBUCKETS;
}

int main(void) {
    const char *keys[] = { "eth0", "lo", "caf\\xc3\\xa9", "\\xc3\\xa9t\\xc3\\xa9" };   // the last two are UTF-8 "café" and "été"
    for (int k = 0; k < 4; k++) {
        int i = hash(keys[k]);
        printf("key %d -> bucket %d\\n", k, i);
        if (i < 0 || i >= NBUCKETS) {
            printf("error: bucket index out of range\\n");
            return 1;
        }
        count[i]++;
    }
    printf("all keys stored\\n");
    return 0;
}
`,
      hint: 'What type is *s, and what value does it have for the byte 0xC3 on x86-64 Linux? What does % give for a negative left operand?',
      rootCause: 'On x86-64 Linux plain char is signed, so the UTF-8 bytes of "é" (0xC3, 0xA9) are read as −61 and −87. For "été" they drive h negative (h = −58817100), and in C the result of % has the sign of the left operand: −58817100 % 8 = −4. Using −4 as an array index would write before the start of count[], so the range check stops the program. (For long keys, the signed int h could also overflow, which is undefined behavior.)',
      fix: 'Hash unsigned bytes into an unsigned accumulator: unsigned h = 0; … h = h * 31 + (unsigned char)*s; and return an unsigned index. Unsigned arithmetic wraps modulo 2³², and h % NBUCKETS is then always between 0 and 7.',
    },
    quiz: [
      { q: 'With h = h*31 + c and m = 8, which bucket does the key "lo" go to? (\'l\' = 108, \'o\' = 111)', options: ['3', '0', '7', '5'], answer: 0, explain: 'h = 108·31 + 111 = 3459, and 3459 % 8 = 3. The program\'s output agrees: bucket 3: lo=1.' },
      { q: 'A chained table has 8 buckets, holds 6 entries, and resizes when the load factor would exceed 0.75. What happens on the next insert of a new key?', options: ['The table doubles to 16 buckets and every entry is rehashed', 'The new key is rejected', 'Only the new key goes into a new bucket 8', 'Nothing special: chains can grow without limit, so it never resizes'], answer: 0, explain: '7/8 = 0.875 > 0.75, so the table grows. Every entry must be rehashed because index = h % m depends on m.' },
      { q: 'The keys "Aa" and "BB" both hash to 2112. What does a chained table do when both are inserted?', options: ['Both are stored in the same bucket\'s chain; search tells them apart with strcmp', 'The second insert overwrites the first', 'The table resizes immediately', 'The second key is stored in the next bucket'], answer: 0, explain: 'A collision is normal. Search compares the full keys along the chain, so equal hashes never mix up different keys. Moving to the next bucket is what open addressing does.' },
      { q: '"eth1" has h = 3123640 and sits in bucket 0 of an 8-bucket table. In which bucket is it after the table doubles to 16 buckets?', options: ['8', '0', '1', '16'], answer: 0, explain: '3123640 % 16 = 8. With power-of-two sizes an entry either stays at i or moves to i + 8.' },
      { q: 'What is the worst-case cost of a search in a chained hash table holding n keys?', options: ['O(n)', 'O(1)', 'O(log n)', 'O(n²)'], answer: 0, explain: 'If all n keys collide into one bucket, search walks a chain of n nodes. O(1) is the average case with a good hash and a bounded load factor.' },
    ],
    practical: { task: 'Run the program. Which bucket holds "eth0"?', accept: ['7', 'bucket 7'], hint: 'Read the line that lists eth0=10.', explain: 'hash("eth0") = 3123639, and 3123639 % 8 = 7.' },
    revisitedIn: ['m7-hash-probe'],
  }),

  L({
    id: 'm7-hash-probe', title: 'Open addressing: linear probing and tombstones',
    summary: 'Open addressing stores entries in the array itself and probes for a free slot on a collision. Deletion needs tombstones, or searches lose keys.',
    prerequisites: ['m7-hash', 'm3-arrays'],
    intro: [
      'Chaining spends a pointer and a separate heap allocation on every entry. **Open addressing** stores the entries directly in the array, at most one key per slot. When a key\'s home slot `h % m` is taken, the table **probes** other slots in a fixed order, the **probe sequence**, until it finds a free one. The simplest order is **linear probing**: try i, then i + 1, i + 2, …, wrapping around at the end of the array. It is like parking: if your spot is taken, you take the next free one along the row.',
      'Search follows exactly the same sequence and stops at the key, or at an EMPTY slot. **An empty slot proves the key is absent**: had the key been inserted, insert would have stopped at that slot and used it. That rule makes deletion tricky. If delete simply marks a slot EMPTY, every key placed after it on the same probe path becomes unreachable, because a later search stops at the new hole. The fix is a **tombstone**: a third state, DELETED, which search treats as "occupied, keep going" and insert may reuse.',
      'Linear probing suffers from **primary clustering**: runs of occupied slots grow, and any key whose home is inside a run ends up at its end, making it longer still. The cost rises steeply with the load factor α. Knuth\'s analysis gives about ½(1 + 1/(1 − α)²) probes for an unsuccessful search: 2.5 at α = 0.5, but 50.5 at α = 0.9. So open-addressing tables resize earlier than chained ones (the lab doubles above 0.5; CPython\'s dict keeps α at most 2/3). Tombstones count toward the load because they lengthen searches. A rehash copies only the live keys, so it removes all tombstones.',
      'Two other probe sequences reduce clustering. **Quadratic probing** tries offsets 1, 4, 9, 16 … (k²) from the home slot, so neighbouring homes no longer merge into one run. **Double hashing** takes the step size from a second hash of the key, so two keys with the same home slot follow different paths. Both still need tombstones for deletion. To run in the step-by-step simulator, this lesson\'s program stores int keys and hashes with `key % 8`. The lab uses string keys with the same h*31 + c hash as the previous lesson; the probing logic is identical.',
    ],
    terms: [
      { term: 'Open addressing', meaning: 'Collision handling in which all entries live in the table\'s array itself, one per slot.' },
      { term: 'Probe sequence', meaning: 'The fixed order of slots tried for a key: home slot, then the next candidates.' },
      { term: 'Linear probing', meaning: 'Probe sequence i, i+1, i+2, … (mod m).' },
      { term: 'Tombstone', meaning: 'A DELETED marker: the slot is free for insert, but search must continue past it.' },
      { term: 'Primary clustering', meaning: 'Occupied runs that grow and merge under linear probing, making probes longer.' },
      { term: 'Quadratic probing', meaning: 'Probe offsets 1, 4, 9, … (k²) from the home slot.' },
      { term: 'Double hashing', meaning: 'Probe step size taken from a second hash function of the key.' },
    ],
    lab: { id: 'hashtable', props: { mode: 'probe' }, caption: 'The same 8-slot table and hash as the chaining lab, but each slot holds one key. Insert keys that share a home slot and watch the probe move slot by slot. Delete one to leave a tombstone, then search for a key behind it and watch the search continue past it. The table doubles to 16 when the load factor would exceed 0.5; the counters show entries, load factor and comparisons.' },
    program: { note: 'Runs in the simulator. 10, 18, 26 and 34 all have home slot 2 (key % 8), so they form a cluster. After delete(18), step through search(26): it passes the tombstone X in slot 3 and finds 26 in slot 4. Then insert(34) reuses the tombstone.', code: `#include <stdio.h>

#define M 8
#define EMPTY 0
#define USED 1
#define DELETED 2                // a tombstone: "something was here, keep probing"

int keys[M];
int state[M];                    // globals start at 0 = EMPTY

// insert key with linear probing; returns the slot used
// (this demo never inserts the same key twice and never fills the table)
int insert(int key) {
    int i = key % M;
    int probes = 0;
    while (state[i] == USED) {   // EMPTY and DELETED slots can both be reused
        i = (i + 1) % M;         // step to the next slot, wrapping around
        probes++;
    }
    keys[i] = key;
    state[i] = USED;
    printf("insert %d -> slot %d (%d extra probes)\\n", key, i, probes);
    return i;
}

// returns the slot holding key, or -1
int search(int key) {
    int i = key % M;
    for (int n = 0; n < M; n++) {
        if (state[i] == EMPTY) return -1;            // a truly empty slot ends the search
        if (state[i] == USED && keys[i] == key) return i;
        i = (i + 1) % M;                             // USED by another key, or DELETED: keep going
    }
    return -1;
}

void delete(int key) {
    int i = search(key);
    if (i >= 0) state[i] = DELETED;                  // NOT EMPTY: that would cut the probe chain
}

// print the table: a key, '.' for EMPTY, 'X' for a tombstone
void show(void) {
    for (int i = 0; i < M; i++) {
        if (state[i] == USED) printf("%d ", keys[i]);
        else if (state[i] == DELETED) printf("X ");
        else printf(". ");
    }
    printf("\\n");
}

int main(void) {
    insert(10);                  // 10 % 8 = 2
    insert(18);                  // also 2: collision, goes to 3
    insert(26);                  // also 2: goes to 4
    insert(5);                   // 5 is free
    show();
    delete(18);                  // slot 3 becomes a tombstone
    show();
    printf("search 26 -> slot %d\\n", search(26));
    printf("search 18 -> slot %d\\n", search(18));
    insert(34);                  // 34 % 8 = 2: reuses the tombstone at slot 3
    show();
    return 0;
}
` },
    internals: [
      '**States.** Each slot is EMPTY (never used), USED or DELETED. Search stops only at EMPTY. Insert may take EMPTY or DELETED. Keys are compared only in USED slots.',
      '**Insert.** This insert reuses the first non-USED slot it meets. That is safe here only because the demo never inserts a key that is already present. A complete insert first searches to the end of the probe path (the key may sit beyond a tombstone), then writes into the first tombstone or empty slot it passed.',
      '**Bound.** The `for (n = 0; n < M; n++)` bound in search matters. If no slot is EMPTY (all USED or DELETED), a search for a missing key would otherwise loop forever. Keeping the load factor below the limit, and resizing to drop tombstones, prevents that in practice.',
      '**Cache.** Linear probing reads neighbouring slots of one array, often within the same 64-byte cache line. That is why it is fast on real hardware despite clustering. Chained tables follow pointers to scattered heap nodes instead.',
      '**Guarantee.** With quadratic probing, a prime table size m and a load factor below 0.5, an insert is guaranteed to find a free slot. Many power-of-two tables use triangular offsets (1, 3, 6, 10 …), which visit every slot when m is a power of two.',
    ],
    experiments: [
      'In the lab, insert "Aa", "BB", "ab" and "bC" ("Aa" and "BB" share home slot 0, "ab" and "bC" share home slot 1). Watch the keys from slot 1 run into the cluster that started at slot 0.',
      'In the lab, delete "BB", then search "bC". Step through the search and watch it pass the tombstone instead of stopping.',
      'In the lab, insert a fifth key so the load factor would exceed 0.5. Step through the resize: does any tombstone survive? Explain why a rehash only needs to copy live keys.',
      'In the program, add insert(2); after insert(34). Predict the slot first: slots 2, 3, 4 and 5 are all USED, so 2 goes to slot 6 after 4 extra probes.',
      'In the program, change delete so it sets state[i] = EMPTY, and run. search 26 now prints -1, although 26 was never deleted.',
      'Change insert to quadratic probing: keep a counter k and try (key % M + k * k) % M for k = 0, 1, 2, …. Insert 10, 18, 26 and compare their slots with linear probing (2, 3, 6 instead of 2, 3, 4).',
    ],
    debug: {
      brief: 'After deleting 11, the program can no longer find 19, although 19 was never deleted. Step through the second search(19).',
      code: `#include <stdio.h>

#define M 8
#define EMPTY 0
#define USED 1

int keys[M];
int state[M];

void insert(int key) {
    int i = key % M;
    while (state[i] == USED) i = (i + 1) % M;
    keys[i] = key;
    state[i] = USED;
}

int search(int key) {
    int i = key % M;
    for (int n = 0; n < M; n++) {
        if (state[i] == EMPTY) return -1;
        if (keys[i] == key) return i;
        i = (i + 1) % M;
    }
    return -1;
}

void delete(int key) {
    int i = search(key);
    if (i >= 0) state[i] = EMPTY;
}

int main(void) {
    insert(3);
    insert(11);                  // 11 % 8 = 3
    insert(19);                  // 19 % 8 = 3
    printf("19 is in slot %d\\n", search(19));
    delete(11);
    printf("19 is in slot %d\\n", search(19));
    return 0;
}
`,
      hint: 'What does search do when it meets an EMPTY slot, and what did delete leave in slot 4?',
      rootCause: '3, 11 and 19 all have home slot 3, so they sit in slots 3, 4 and 5. delete(11) marks slot 4 EMPTY. The second search(19) starts at slot 3 (key 3, not 19), moves to slot 4, sees EMPTY and concludes that 19 is absent: the hole cut the probe path.',
      fix: 'Add a DELETED state (a tombstone): delete sets state[i] = DELETED, and search keeps going past DELETED slots, comparing keys only when state[i] == USED.',
    },
    quiz: [
      { q: 'M = 8, hash = key % 8, linear probing, empty table. Insert 3, 11, 19 and then 4. Which slot does 4 get?', options: ['6', '4', '5', '7'], answer: 0, explain: '3, 11, 19 fill slots 3, 4, 5. The home slot of 4 is 4 (taken), then 5 (taken), then 6. Clustering: 4 never collided with a key of its own home, yet it had to probe twice.' },
      { q: 'Why can\'t delete simply mark the slot EMPTY?', options: ['Searches for keys placed later on the same probe path would stop at the hole and miss them', 'EMPTY slots cannot be reused by insert', 'It would change the hash function', 'It would make the load factor negative'], answer: 0, explain: 'Search treats EMPTY as "the key cannot be further along". A tombstone keeps the path connected.' },
      { q: 'A search for a key that is not in the table stops when…', options: ['it reaches an EMPTY slot, or has checked every slot', 'it reaches the first tombstone', 'it reaches the end of the array', 'it has made 2 probes'], answer: 0, explain: 'Tombstones must be skipped, and the probe wraps around at the end of the array.' },
      { q: 'Using ½(1 + 1/(1 − α)²) for an unsuccessful search under linear probing, roughly how many probes are needed at α = 0.9?', options: ['About 50', 'About 2.5', 'About 10', 'About 1'], answer: 0, explain: '1/(0.1)² = 100, so ½(1 + 100) = 50.5. At α = 0.5 it is ½(1 + 4) = 2.5. This is why open-addressing tables resize early.' },
    ],
    practical: { task: 'Run the program. How many extra probes did insert 26 need?', accept: ['2'], hint: 'Read the line "insert 26 -> slot …".', explain: 'Home slot 2 holds 10 and slot 3 holds 18, so 26 lands in slot 4 after 2 extra probes.' },
  }),

  L({
    id: 'm7-bintree', title: 'Binary trees and traversals',
    summary: 'A binary tree gives each node up to two children. Traverse it recursively in preorder, inorder or postorder, row by row with a queue, and free it in postorder.',
    prerequisites: ['m3-recursion', 'm3-struct', 'm7-queue'],
    intro: [
      'Arrays and lists are linear: every element has one successor. A **tree** branches, like a family tree or a folder hierarchy. In a **binary tree** each node has at most two children, called left and right. In C a node is a struct with a value and two pointers; NULL means "no child here". A **parent / child** pair is a node and a node directly below it.',
      'Every tree has a **root / leaf** pair of ends: the root is the top node (it has no parent), and a leaf has no children. The **depth** of a node is the number of edges from the root down to it; the root has depth 0. The **height** of a tree is the length of its longest root-to-leaf path. Books count it differently: this lesson counts nodes (a leaf has height 1, an empty tree 0); many count edges (a leaf has height 0). Every node is the root of its own **subtree**.',
      'Trees are recursive by nature. A binary tree is either empty (NULL), or a node with a left binary tree and a right binary tree. So most tree functions are one base case for NULL plus two recursive calls: `count = 1 + count(left) + count(right)` and `height = 1 + max(height(left), height(right))`.',
      'A **traversal** visits every node exactly once. The three depth-first orders, **preorder / inorder / postorder**, differ only in when the node itself is visited: node-left-right, left-node-right, left-right-node. **Level-order** (breadth-first) visits the tree row by row, top to bottom. It uses a queue instead of recursion: dequeue a node, visit it, enqueue its children. Postorder is exactly what freeing needs: **free a node only after both its subtrees**, because freeing it first destroys the left and right pointers you still need. Trees appear everywhere: expression trees in compilers, directory trees, parse trees, and the search trees, heaps and tries of the next lessons.',
    ],
    terms: [
      { term: 'Root / leaf', meaning: 'The top node, with no parent / a node with no children.' },
      { term: 'Parent / child', meaning: 'A node and a node directly below it.' },
      { term: 'Subtree', meaning: 'A node together with all nodes below it.' },
      { term: 'Depth', meaning: 'Edges from the root to a node (root = 0).' },
      { term: 'Height', meaning: 'Length of the longest root-to-leaf path. Here counted in nodes: leaf = 1, empty tree = 0.' },
      { term: 'Preorder / inorder / postorder', meaning: 'Depth-first visit orders: node first / node between the subtrees / node last.' },
      { term: 'Level-order (BFS)', meaning: 'Breadth-first visit, row by row, driven by a queue.' },
    ],
    lab: { id: 'tree', props: { mode: 'traverse' }, caption: 'A fixed tree. Choose preorder, inorder, postorder or level-order and step: each step visits one node, the visit order builds up underneath, and the panel shows the recursion stack (or the queue, for level-order). Compare when a node is entered with when it is actually visited.' },
    program: { realOnly: true, note: 'Runs in Real mode (struct + malloc). Step into preorder and watch the call stack grow: preorder(1) → preorder(2) → preorder(4) → preorder(NULL). In destroy, free(t) runs only after both recursive calls have returned.', code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int val;
    struct node *left, *right;
};

struct node *make(int val, struct node *left, struct node *right) {
    struct node *n = malloc(sizeof *n);
    n->val = val;
    n->left = left;
    n->right = right;
    return n;
}

void preorder(struct node *t) {          // node, left, right
    if (t == NULL) return;
    printf("%d ", t->val);
    preorder(t->left);
    preorder(t->right);
}

void inorder(struct node *t) {           // left, node, right
    if (t == NULL) return;
    inorder(t->left);
    printf("%d ", t->val);
    inorder(t->right);
}

void postorder(struct node *t) {         // left, right, node
    if (t == NULL) return;
    postorder(t->left);
    postorder(t->right);
    printf("%d ", t->val);
}

void levelorder(struct node *root) {     // breadth-first, with an array queue
    struct node *queue[16];
    int head = 0, tail = 0;
    queue[tail++] = root;
    while (head < tail) {
        struct node *t = queue[head++];  // dequeue
        printf("%d ", t->val);
        if (t->left) queue[tail++] = t->left;    // enqueue children
        if (t->right) queue[tail++] = t->right;
    }
}

int count(struct node *t) {
    if (t == NULL) return 0;
    return 1 + count(t->left) + count(t->right);
}

int height(struct node *t) {             // nodes on the longest root-to-leaf path
    if (t == NULL) return 0;
    int hl = height(t->left), hr = height(t->right);
    return 1 + (hl > hr ? hl : hr);
}

void destroy(struct node *t) {           // postorder: children first, then the node
    if (t == NULL) return;
    destroy(t->left);
    destroy(t->right);
    free(t);
}

int main(void) {
    /*         1
     *       /   \\
     *      2     3
     *     / \\     \\
     *    4   5     6
     */
    struct node *root = make(1, make(2, make(4, NULL, NULL), make(5, NULL, NULL)),
                                make(3, NULL, make(6, NULL, NULL)));
    printf("pre:   "); preorder(root);   printf("\\n");
    printf("in:    "); inorder(root);    printf("\\n");
    printf("post:  "); postorder(root);  printf("\\n");
    printf("level: "); levelorder(root); printf("\\n");
    printf("count = %d, height = %d\\n", count(root), height(root));
    destroy(root);
    return 0;
}
` },
    internals: [
      '**Recursion depth.** A traversal recurses as deep as the tree is high, plus one for the call on a NULL child. A balanced tree with a million nodes has a height of about 20. A degenerate one-sided tree of a million nodes needs a million stack frames, which can overflow the default 8 MiB stack.',
      '**Count calls.** A binary tree with n nodes has n + 1 NULL child pointers: there are 2n pointers, and n − 1 of them point at nodes (every node except the root has one parent). A recursive traversal therefore makes 2n + 1 calls: O(n). This tree has 6 nodes, 7 NULL pointers and 13 calls per traversal.',
      '**Queue vs stack.** Level-order uses a queue (first in, first out). Replace it with a stack (last in, first out), push the right child before the left, and the same loop produces exactly the preorder. The array queue here has 16 slots, enough for this small tree; a general version uses the queue from the queue lesson.',
      '**Postorder work.** count, height and destroy are postorder computations: they need the results for both children before they can finish the node.',
      '**Memory.** On x86-64, sizeof(struct node) is 24 bytes: a 4-byte int, 4 bytes of padding so the pointers are 8-byte aligned, and two 8-byte pointers. glibc\'s malloc rounds each request up to a 32-byte chunk, including its own header.',
      '**Uses.** Each order has a classic job. Inorder of a binary search tree gives sorted output (next lesson). Preorder lists a parent before its children, which is how you copy or save a tree. Postorder evaluates an expression tree, operands before their operator.',
    ],
    experiments: [
      'In the lab, run all four traversals on the same tree and write down the orders. Which node is always first in preorder, and always last in postorder?',
      'In the lab\'s level-order, watch the queue. A node is added when its parent is visited and removed when it is visited itself.',
      'In the program, give node 3 a left child: make(3, make(7, NULL, NULL), make(6, NULL, NULL)). Predict all four orders and the height, then run.',
      'Turn levelorder into a stack: take nodes from the end (queue[--tail]) while tail > 0, and push the right child before the left. The output becomes 1 2 4 5 3 6, the preorder.',
      'Add an int depth parameter to preorder (call it with 0, pass depth + 1 to the children) and print each value with its depth.',
      'Before trying it, explain what would go wrong if destroy called free(t) before its two recursive calls. (t->left would be read from freed memory: undefined behavior that a sanitizer reports as heap-use-after-free.)',
    ],
    debug: {
      brief: 'height() gives the right answer for the first tree, but the program crashes while computing the height of the second one. Run it, then step until the crash and look at t.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int val;
    struct node *left, *right;
};

struct node *make(int val, struct node *left, struct node *right) {
    struct node *n = malloc(sizeof *n);
    n->val = val;
    n->left = left;
    n->right = right;
    return n;
}

// height in nodes: a leaf has height 1
int height(struct node *t) {
    if (t->left == NULL && t->right == NULL) return 1;   // a leaf
    int hl = height(t->left), hr = height(t->right);
    return 1 + (hl > hr ? hl : hr);
}

void destroy(struct node *t) {
    if (t == NULL) return;
    destroy(t->left);
    destroy(t->right);
    free(t);
}

int main(void) {
    struct node *full = make(2, make(1, NULL, NULL), make(3, NULL, NULL));
    printf("full tree: height %d\\n", height(full));
    struct node *chain = make(1, NULL, make(2, NULL, NULL));
    printf("chain: height %d\\n", height(chain));
    destroy(full);
    destroy(chain);
    return 0;
}
`,
      hint: 'Which call can reach the first line of height() with t == NULL?',
      rootCause: 'The base case only handles leaves. In the second tree node 1 has a right child but no left child, so it is not a leaf, and height(t->left) is called with t == NULL. The next t->left reads address 0x8 (the offset of left inside struct node): a NULL-pointer dereference, and the process is killed by SIGSEGV. The first tree worked only because every node there has zero or two children.',
      fix: 'Make the empty tree the base case: if (t == NULL) return 0; — a leaf then gets 1 + max(0, 0) = 1 automatically, and the special leaf test is unnecessary.',
    },
    quiz: [
      { q: 'For the program\'s tree, what does inorder print?', code: `        1
      /   \\
     2     3
    / \\     \\
   4   5     6`, options: ['4 2 5 1 3 6', '1 2 4 5 3 6', '4 5 2 6 3 1', '1 2 3 4 5 6'], answer: 0, explain: 'Left subtree (4 2 5), then the root 1, then the right subtree (3 6). The others are preorder, postorder and level-order.' },
      { q: 'For the same tree, what does postorder print?', options: ['4 5 2 6 3 1', '4 2 5 6 3 1', '1 3 6 2 5 4', '6 3 5 4 2 1'], answer: 0, explain: 'Both subtrees completely before the node: 4 5 2, then 6 3, then the root 1 last.' },
      { q: 'How many NULL child pointers does a binary tree with 6 nodes have?', options: ['7', '6', '5', '12'], answer: 0, explain: '6 nodes have 12 child pointers; 5 of them point at the non-root nodes, so 7 are NULL. In general n + 1.' },
      { q: 'Why does destroy free a node only after both recursive calls?', options: ['free(t) first would make t->left and t->right reads of freed memory', 'free requires its argument to be a leaf', 'Preorder would free the nodes twice', 'It is only a style convention'], answer: 0, explain: 'After free(t), the node\'s memory may be reused by the allocator; reading t->left from it is undefined behavior. Postorder frees children first.' },
      { q: 'Which data structure drives a level-order traversal?', options: ['A queue', 'A stack', 'A hash table', 'A sorted array'], answer: 0, explain: 'First in, first out: nodes are visited in the order they were discovered, which is row by row.' },
    ],
    practical: { task: 'Run the program. What height does it print?', accept: ['3', 'height = 3'], hint: 'The last output line.', explain: 'The longest root-to-leaf paths (1-2-4, 1-2-5, 1-3-6) have 3 nodes.' },
  }),

  L({
    id: 'm7-bst', title: 'Binary search trees',
    summary: 'A binary search tree keeps smaller keys on the left and larger keys on the right, so search and insert cost O(h). Delete has three cases, and sorted input turns the tree into a list.',
    prerequisites: ['m7-bintree'],
    intro: [
      'A **binary search tree** (BST) is a binary tree with one rule, the **BST invariant**: **at every node, all keys in the left subtree are smaller and all keys in the right subtree are larger**. This lesson stores no duplicates; some implementations send equal keys consistently to one side. An inorder traversal of a BST therefore visits the keys in sorted order. That gives a quick check of the invariant, and it is the idea behind tree sort.',
      'Search uses the invariant like binary search, a game of "higher or lower". Compare with the current node: a smaller key can only be in the left subtree, a larger one only in the right. One comparison per level, so the cost is O(h) for a tree of height h. Insert makes the same walk and hangs a new leaf at the NULL link where the search fell off the tree. The recursive insert returns the root of the subtree it was given, and the caller stores it: `t->left = insert(t->left, key)`. That assignment is what links the new node to its parent. An iterative version walks a pointer to the link itself (`struct node **`) and writes the new node through it.',
      'Delete has three cases. A **leaf**: remove it, and its parent\'s link becomes NULL. **One child**: the child takes the node\'s place. **Two children**: copy in the node\'s **inorder successor**, the smallest key in its right subtree (go right once, then left until there is no left child). Then delete the successor from the right subtree, which is easy because it has no left child. Using the inorder predecessor, the largest key on the left, works equally well.',
      'The shape depends on the insertion order. Keys in random order give a height close to logarithmic on average. Keys in sorted order (1, 2, 3 …) give a **degenerate tree**: every node has only a right child, the height is n, and every operation becomes O(n). It is a linked list with an extra NULL pointer per node. The next lesson fixes this with balancing.',
    ],
    terms: [
      { term: 'BST invariant', meaning: 'Left subtree keys < node key < right subtree keys, at every node.' },
      { term: 'Inorder successor', meaning: 'The next larger key: for a node with a right subtree, the leftmost node of that subtree.' },
      { term: 'Degenerate tree', meaning: 'A tree where each node has at most one child: height n, effectively a linked list.' },
      { term: 'O(h)', meaning: 'Cost proportional to the tree\'s height h, between about log₂ n and n.' },
    ],
    lab: { id: 'tree', props: { mode: 'bst' }, caption: 'Type numbers to insert, search or delete. Each step highlights the node being compared and the direction taken: left when the key is smaller, right when it is larger. Delete names its case (leaf, one child, or two children) and, for two children, shows the inorder successor being found and copied up.' },
    program: { realOnly: true, note: 'Runs in Real mode (struct + malloc). Step into delete(root, 50): the node has two children, so the loop walks to 60 (the leftmost node of the right subtree), copies 60 into the root, and deletes the old 60 node, which is a leaf.', code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    struct node *left, *right;
};

// recursive insert: returns the (possibly new) root of this subtree
struct node *insert(struct node *t, int key) {
    if (t == NULL) {                     // empty spot found: the new node goes here
        struct node *n = malloc(sizeof *n);
        n->key = key;
        n->left = n->right = NULL;
        return n;
    }
    if (key < t->key) t->left = insert(t->left, key);
    else if (key > t->key) t->right = insert(t->right, key);
    return t;                            // equal keys are ignored (no duplicates)
}

// iterative search: one comparison per level
struct node *search(struct node *t, int key) {
    while (t != NULL && t->key != key)
        t = key < t->key ? t->left : t->right;
    return t;
}

struct node *delete(struct node *t, int key) {
    if (t == NULL) return NULL;          // key not in the tree
    if (key < t->key) t->left = delete(t->left, key);
    else if (key > t->key) t->right = delete(t->right, key);
    else if (t->left == NULL || t->right == NULL) {   // leaf or one child
        struct node *child = t->left ? t->left : t->right;
        free(t);
        return child;                    // the parent links to the child (or NULL)
    } else {                             // two children
        struct node *s = t->right;       // inorder successor: leftmost node of the right subtree
        while (s->left != NULL) s = s->left;
        t->key = s->key;                 // copy the successor's key here...
        t->right = delete(t->right, s->key);   // ...and delete the successor (it has no left child)
    }
    return t;
}

void inorder(struct node *t) {
    if (t == NULL) return;
    inorder(t->left);
    printf("%d ", t->key);
    inorder(t->right);
}

void destroy(struct node *t) {
    if (t == NULL) return;
    destroy(t->left);
    destroy(t->right);
    free(t);
}

int main(void) {
    int keys[] = { 50, 30, 70, 20, 40, 60, 80 };
    struct node *root = NULL;
    for (int i = 0; i < 7; i++)
        root = insert(root, keys[i]);
    printf("inorder: "); inorder(root); printf("\\n");
    printf("search 60: %s\\n", search(root, 60) ? "found" : "not found");
    printf("search 65: %s\\n", search(root, 65) ? "found" : "not found");
    root = delete(root, 20);             // a leaf
    root = delete(root, 30);             // one child (40)
    root = delete(root, 50);             // two children: replaced by 60
    printf("after deletes: "); inorder(root); printf("\\n");
    printf("root is now %d\\n", root->key);
    destroy(root);
    return 0;
}
` },
    internals: [
      '**One path.** Search, insert and delete all follow one root-to-leaf path: O(h). For n keys, h is at least ⌈log₂(n + 1)⌉ (the program\'s 7 keys form a perfect tree of height 3) and at most n.',
      '**Why the successor.** It is larger than every key in the left subtree and smaller than every other key in the right subtree, so placing it at the node keeps the invariant. It has no left child (that child would be smaller still), so removing it is the leaf or one-child case.',
      '**Copy or relink.** Copying the successor\'s key, as here, is simple. If nodes carry large data, or other code holds pointers to specific nodes, implementations relink the successor node into the deleted node\'s position instead of copying.',
      '**Iterative insert.** No recursion needed: `struct node **p = &root; while (*p) p = key < (*p)->key ? &(*p)->left : &(*p)->right; *p = new_node;`. Writing through p updates either root or the parent\'s left or right child pointer.',
      '**Sorted input.** Inserting n keys in sorted order costs 0 + 1 + … + (n − 1) = n(n − 1)/2 comparisons: O(n²) to build a tree that a hash table would build in O(n).',
      '**Ordered queries.** A BST offers what a hash table cannot. Minimum and maximum (leftmost and rightmost nodes), the next larger key, and range queries such as "all keys between 30 and 60" are all O(h) plus the size of the answer.',
    ],
    experiments: [
      'In the lab, insert 50, 30, 70, 20, 40, 60, 80, then search 65. Count the comparisons: 50, 70, 60, then the walk falls off at a NULL link.',
      'In the lab, delete 20 (leaf), then 30 (one child), then 50 (two children), and watch each case. It is the same sequence as the program.',
      'In the lab, reset and insert 1, 2, 3, 4, 5, 6, 7 in order. Look at the shape, then search 7 and count the comparisons.',
      'In the program, change keys to { 10, 20, 30, 40, 50, 60, 70 } and predict the output. (After the deletes it prints 10 40 60 70, and the root is still 10: the tree is a chain.)',
      'Replace the recursive insert with the iterative struct node ** version from the internals, and check that the output is unchanged.',
      'Write tree_min(t), which follows left links until the next one is NULL. Print the minimum before and after the deletes.',
    ],
    debug: {
      brief: 'Three keys are inserted, but count() reports that the tree has 0 nodes. Step into insert and watch root in main.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    struct node *left, *right;
};

void insert(struct node *t, int key) {
    if (t == NULL) {
        t = malloc(sizeof *t);
        t->key = key;
        t->left = t->right = NULL;
        return;
    }
    if (key < t->key) insert(t->left, key);
    else if (key > t->key) insert(t->right, key);
}

int count(struct node *t) {
    if (t == NULL) return 0;
    return 1 + count(t->left) + count(t->right);
}

int main(void) {
    struct node *root = NULL;
    insert(root, 50);
    insert(root, 30);
    insert(root, 70);
    printf("nodes in tree: %d\\n", count(root));
    return 0;
}
`,
      hint: 'insert receives a copy of root. What happens to a value assigned to a parameter when the function returns?',
      rootCause: 'C passes arguments by value: t is a local copy of root. insert(root, 50) stores the new node in its own t, and that copy disappears when insert returns, so root in main stays NULL. Every call does the same, and even with a non-empty tree, insert(t->left, key) would lose the new node because nothing writes it into the parent\'s left field. All three nodes become unreachable; a leak checker such as AddressSanitizer reports 72 bytes leaked in 3 allocations.',
      fix: 'Return the subtree root and store it: struct node *insert(struct node *t, int key) { … return t; }, with t->left = insert(t->left, key); in the recursion and root = insert(root, 50); in main. Alternatively, pass a struct node ** and write *link = new_node.',
    },
    quiz: [
      { q: 'In the program\'s original tree (50; 30, 70; 20, 40, 60, 80), which keys are compared when searching for 45?', options: ['50, 30, 40', '50, 70, 60', '50, 40', '20, 30, 40, 50'], answer: 0, explain: '45 < 50 → left to 30; 45 > 30 → right to 40; 45 > 40 → right, which is NULL: not found after 3 comparisons.' },
      { q: 'In that same tree, 50 is deleted using the inorder successor. Which key ends up at the root?', options: ['60', '40', '70', '30'], answer: 0, explain: 'The successor is the leftmost node of the right subtree (70 → 60). The program prints "root is now 60" (there, after 20 and 30 were deleted first, which does not change the right subtree).' },
      { q: 'The keys 1, 2, …, 1000 are inserted in increasing order into an empty BST. What is its height (in nodes)?', options: ['1000', '10', '500', '11'], answer: 0, explain: 'Each new key is larger than all previous ones, so it becomes the right child of the last node: a chain of 1000. A balanced tree would have height 10.' },
      { q: 'Keys 8, 3, 10, 1, 6 are inserted into an empty BST. What does an inorder traversal print?', options: ['1 3 6 8 10', '8 3 1 6 10', '1 6 3 10 8', '8 3 10 1 6'], answer: 0, explain: 'Inorder of any BST is sorted. The others are preorder, postorder and level-order.' },
      { q: 'Where is the inorder successor of a node that has two children?', options: ['The leftmost node of its right subtree', 'The rightmost node of its left subtree', 'Its parent', 'Its right child, always'], answer: 0, explain: 'The rightmost node of the left subtree is the predecessor. The right child is the successor only if it has no left child.' },
    ],
    practical: { task: 'Run the program. Which key is at the root after the three deletes?', accept: ['60'], hint: 'The last line of output.', explain: '50 had two children; its inorder successor 60 was copied into the root.' },
    revisitedIn: ['m7-avl'],
  }),

  L({
    id: 'm7-avl', title: 'Balanced trees: AVL rotations, red-black trees and B-trees', level: 'advanced',
    summary: 'Rotations keep a BST\'s height at O(log n) for any input order. Red-black trees and B-trees solve the same problem with different trade-offs.',
    prerequisites: ['m7-bst'],
    intro: [
      'BST operations cost O(h), and h depends on the order the keys arrive in: from about log₂ n up to n. A **self-balancing tree** restructures itself during every insert and delete so that h stays O(log n) for any input order. An **AVL tree** (Adelson-Velsky and Landis, 1962) stores a height in every node and keeps the **balance factor** bf = height(left) − height(right) at −1, 0 or +1 for every node. An insert changes heights only on the path from the new leaf back up to the root, so the recursive insert recomputes heights as it returns and checks each node\'s balance factor.',
      'When a node reaches +2 or −2, a **rotation** fixes it. A rotation changes three links, keeps the inorder order (so the BST invariant still holds) and costs O(1). The four cases, **LL / RR / LR / RL**, are named after the path from the unbalanced node toward the new key. LL (into the left child\'s left subtree): one right rotation. RR: one left rotation. LR (into the left child\'s right subtree): left-rotate the child, then right-rotate the node. RL: the mirror image. After an insert, one single or double rotation restores the subtree\'s previous height, so no node above it needs fixing.',
      'The guarantee: **an AVL tree with n nodes has height below about 1.44·log₂(n + 2)**, so search, insert and delete are O(log n) in the worst case. The proof counts the fewest nodes an AVL tree of height h can have: N(h) = N(h − 1) + N(h − 2) + 1, which grows like the Fibonacci numbers. Deletion also uses rotations, and may need them at several levels on the way up.',
      'Other trees solve the same problem differently. A **red-black tree** relaxes the rule: every node is red or black, a red node never has a red child, and every path from a node down to a NULL link passes the same number of black nodes. That bounds the height by 2·log₂(n + 1), a bit taller than AVL, but an insert needs at most 2 rotations and a delete at most 3. GCC\'s std::map and the Linux kernel\'s lib/rbtree.c (used, for example, by the scheduler\'s run queue) are red-black trees. A **B-tree** holds many keys per node (often hundreds), with one more child than keys, sized to fill a disk block or page. A tree of a billion keys is then only about 4 levels deep, so a lookup reads about 4 blocks. Databases (SQLite, PostgreSQL and MySQL/InnoDB indexes, mostly the B+-tree variant) and filesystems (Btrfs, XFS) are built on them. This course implements neither; the AVL tree shows the core idea of rebalancing with rotations.',
    ],
    terms: [
      { term: 'Self-balancing tree', meaning: 'A search tree that restructures itself to keep its height O(log n).' },
      { term: 'Balance factor', meaning: 'height(left) − height(right); AVL keeps it in {−1, 0, +1}.' },
      { term: 'Rotation', meaning: 'An O(1) relinking of a parent and child that keeps the inorder order but changes heights.' },
      { term: 'LL / RR / LR / RL', meaning: 'The four imbalance cases, named by the two steps from the unbalanced node toward the new key.' },
      { term: 'Red-black tree', meaning: 'A balanced BST using node colors: height ≤ 2·log₂(n + 1), cheaper updates than AVL.' },
      { term: 'B-tree', meaning: 'A balanced search tree with many keys per node, designed for block storage.' },
    ],
    lab: { id: 'tree', props: { mode: 'avl' }, caption: 'Insert numbers. Every node shows its height and balance factor. When an insert leaves a node at +2 or −2, the rotation (LL, RR, LR or RL) appears as its own step. Reset between tries: 1, 2, 3 gives RR; 3, 2, 1 gives LL; 3, 1, 2 gives LR; 1, 3, 2 gives RL.' },
    program: { realOnly: true, note: 'Runs in Real mode (struct + malloc). The keys trigger all four cases in turn: LL at 30, RR at 30, LR at 10 and RL at 50. Step into rotate_right and watch the three pointer changes, then the height updates: y first, because after the rotation y is x\'s child.', code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    int height;                          // a leaf has height 1, an empty tree 0
    struct node *left, *right;
};

#define H(t) ((t) ? (t)->height : 0)        // height of a possibly empty subtree

void update(struct node *t) {                // recompute from the children
    int hl = H(t->left), hr = H(t->right);
    t->height = 1 + (hl > hr ? hl : hr);
}

/*      y            x
 *     / \\          / \\
 *    x   C  ==>   A   y
 *   / \\              / \\
 *  A   B            B   C
 */
struct node *rotate_right(struct node *y) {
    struct node *x = y->left;
    y->left = x->right;                  // B changes parent
    x->right = y;
    update(y);                           // y is now below x: update it first
    update(x);
    return x;                            // x is the new root of this subtree
}

struct node *rotate_left(struct node *x) {   // the mirror image
    struct node *y = x->right;
    x->right = y->left;
    y->left = x;
    update(x);
    update(y);
    return y;
}

struct node *insert(struct node *t, int key) {
    if (t == NULL) {
        t = malloc(sizeof *t);
        t->key = key;
        t->height = 1;
        t->left = t->right = NULL;
        return t;
    }
    if (key < t->key) t->left = insert(t->left, key);
    else t->right = insert(t->right, key);
    update(t);
    int b = H(t->left) - H(t->right);     // balance factor
    if (b > 1 && key < t->left->key) {           // LL: one right rotation
        printf("  LL at %d\\n", t->key);
        return rotate_right(t);
    }
    if (b < -1 && key > t->right->key) {         // RR: one left rotation
        printf("  RR at %d\\n", t->key);
        return rotate_left(t);
    }
    if (b > 1) {                                 // LR: left-rotate the child, then right-rotate
        printf("  LR at %d\\n", t->key);
        t->left = rotate_left(t->left);
        return rotate_right(t);
    }
    if (b < -1) {                                // RL: right-rotate the child, then left-rotate
        printf("  RL at %d\\n", t->key);
        t->right = rotate_right(t->right);
        return rotate_left(t);
    }
    return t;                                    // already balanced
}

void preorder(struct node *t) {          // prints key(height)
    if (t == NULL) return;
    printf("%d(h%d) ", t->key, t->height);
    preorder(t->left);
    preorder(t->right);
}

void destroy(struct node *t) {
    if (t == NULL) return;
    destroy(t->left);
    destroy(t->right);
    free(t);
}

int main(void) {
    int keys[] = { 30, 20, 10, 40, 50, 5, 7, 60, 55 };
    struct node *root = NULL;
    int n = sizeof keys / sizeof keys[0];
    for (int i = 0; i < n; i++) {
        printf("insert %d\\n", keys[i]);
        root = insert(root, keys[i]);
    }
    printf("preorder: "); preorder(root); printf("\\n");
    printf("height %d for %d keys\\n", H(root), n);
    destroy(root);
    return 0;
}
` },
    internals: [
      '**Rotate.** rotate_right(y): x = y->left becomes the subtree root, y becomes x\'s right child, and x\'s old right subtree B moves to y\'s left. Inorder before: A x B y C; after: A x B y C. Only the heights of x and y change, because A, B and C keep their contents.',
      '**Update heights.** Heights must be recomputed bottom-up. After a right rotation y is below x, so update(y) comes before update(x). In insert, update(t) runs after the recursive call has returned, so each node sees its children\'s new heights.',
      '**Pick the case.** This insert picks the case by comparing the new key with the child\'s key, which works because the new key is in the heavier subtree. Deletion has no new key to compare, so it looks at the child\'s balance factor instead (and a child bf of 0 can occur there).',
      '**Cost.** An insert walks down O(log n) levels and back up, updating heights, and performs at most one single or double rotation. Each node stores an int height; some implementations store only the balance factor, in 2 bits.',
      '**Minimum sizes.** The fewest nodes for each AVL height: N(1) = 1, N(2) = 2, N(3) = 4, N(4) = 7, N(5) = 12. With 9 keys a height of 5 is impossible, and a height of 3 holds at most 7 keys, so the program\'s height 4 is the only possibility.',
      '**Choose.** AVL trees are more strictly balanced, so lookups are slightly faster. Red-black trees rotate less on updates. B-trees minimize block reads and are also cache-friendly in memory, because one node\'s keys sit next to each other.',
    ],
    experiments: [
      'In the lab, insert 1 to 7 in increasing order. Count the rotations (all RR) and compare the final shape with the chain the BST lab built from the same input.',
      'In the lab, try the four three-key sequences from the caption. Before each rotation step, say which node will become the new subtree root.',
      'In the program, change the keys to { 1, 2, 3, 4, 5, 6, 7 }. It prints RR at 1, 3, 2 and 5, then 4(h3) 2(h2) 1(h1) 3(h1) 6(h2) 5(h1) 7(h1).',
      'Remove the four rebalancing if-blocks (keep update(t)) and insert 1 to 7 again: the heights show a chain of height 7.',
      'Write check(t), which returns 0 if any node\'s balance factor is outside −1 … +1, and call it after every insert.',
    ],
    debug: {
      brief: 'This AVL insert reports a height of 6 for a tree of only 5 keys, and the output shows a rotation at 20. Step through the first rotation and watch the height fields of 20 and 30.',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>

struct node {
    int key;
    int height;                          // a leaf has height 1, an empty tree 0
    struct node *left, *right;
};

#define H(t) ((t) ? (t)->height : 0)        // height of a possibly empty subtree

void update(struct node *t) {                // recompute from the children
    int hl = H(t->left), hr = H(t->right);
    t->height = 1 + (hl > hr ? hl : hr);
}

/*      y            x
 *     / \\          / \\
 *    x   C  ==>   A   y
 *   / \\              / \\
 *  A   B            B   C
 */
struct node *rotate_right(struct node *y) {
    struct node *x = y->left;
    y->left = x->right;                  // B changes parent
    x->right = y;
    update(x);
    update(y);
    return x;                            // x is the new root of this subtree
}

struct node *rotate_left(struct node *x) {   // the mirror image
    struct node *y = x->right;
    x->right = y->left;
    y->left = x;
    update(x);
    update(y);
    return y;
}

struct node *insert(struct node *t, int key) {
    if (t == NULL) {
        t = malloc(sizeof *t);
        t->key = key;
        t->height = 1;
        t->left = t->right = NULL;
        return t;
    }
    if (key < t->key) t->left = insert(t->left, key);
    else t->right = insert(t->right, key);
    update(t);
    int b = H(t->left) - H(t->right);     // balance factor
    if (b > 1 && key < t->left->key) {           // LL: one right rotation
        printf("  LL at %d\\n", t->key);
        return rotate_right(t);
    }
    if (b < -1 && key > t->right->key) {         // RR: one left rotation
        printf("  RR at %d\\n", t->key);
        return rotate_left(t);
    }
    if (b > 1) {                                 // LR: left-rotate the child, then right-rotate
        printf("  LR at %d\\n", t->key);
        t->left = rotate_left(t->left);
        return rotate_right(t);
    }
    if (b < -1) {                                // RL: right-rotate the child, then left-rotate
        printf("  RL at %d\\n", t->key);
        t->right = rotate_right(t->right);
        return rotate_left(t);
    }
    return t;                                    // already balanced
}

void preorder(struct node *t) {          // prints key(height)
    if (t == NULL) return;
    printf("%d(h%d) ", t->key, t->height);
    preorder(t->left);
    preorder(t->right);
}

void destroy(struct node *t) {
    if (t == NULL) return;
    destroy(t->left);
    destroy(t->right);
    free(t);
}

int main(void) {
    int keys[] = { 30, 20, 10, 5, 4 };
    struct node *root = NULL;
    int n = sizeof keys / sizeof keys[0];
    for (int i = 0; i < n; i++) {
        printf("insert %d\\n", keys[i]);
        root = insert(root, keys[i]);
    }
    printf("preorder: "); preorder(root); printf("\\n");
    printf("height %d for %d keys\\n", H(root), n);
    destroy(root);
    return 0;
}
`,
      hint: 'When rotate_right computes x\'s height, has y\'s height been corrected yet? Where is y after the rotation?',
      rootCause: 'rotate_right updates x before y. After the rotation y is x\'s right child, but y still holds its old height, so x gets a height that is too large: in the first rotation 20 gets 1 + max(1, 3) = 4 instead of 2. In the rotation at 10, node 5 gets 4 instead of 2, so its parent 20 computes a balance factor of +3 and performs an LL rotation that a correct AVL tree does not need, after which 5 gets height 6. With correct heights the same keys give 20(h3) 5(h2) 4(h1) 10(h1) 30(h1) and only two rotations.',
      fix: 'Update the lower node first: in rotate_right call update(y); and then update(x);. (rotate_left already updates x, its lower node, first.)',
    },
    quiz: [
      { q: 'The keys 1, 2, 3 are inserted into an empty AVL tree. Which case occurs?', options: ['RR: a single left rotation at 1', 'LL: a single right rotation at 3', 'RL: a double rotation', 'None: the tree stays balanced'], answer: 0, explain: 'After 3 is inserted, node 1 has bf = 0 − 2 = −2 and the new key went right, then right. A left rotation makes 2 the root.' },
      { q: 'The keys 3, 1, 2 are inserted into an empty AVL tree. Which key is at the root afterwards?', options: ['2', '3', '1', 'It depends on the hash'], answer: 0, explain: 'This is the LR case: left-rotate 1, then right-rotate 3. The middle key 2 ends up at the root, with 1 and 3 as children.' },
      { q: 'A node\'s left subtree has height 3 and its right subtree height 1. What is its balance factor, and is it allowed in an AVL tree?', options: ['+2: not allowed, a rotation is needed', '+2: allowed', '−2: not allowed', '+1: allowed'], answer: 0, explain: 'bf = 3 − 1 = 2. AVL allows only −1, 0 and +1.' },
      { q: 'What is the fewest number of nodes an AVL tree of height 4 can have (counting height in nodes)?', options: ['7', '4', '8', '15'], answer: 0, explain: 'N(4) = N(3) + N(2) + 1 = 4 + 2 + 1 = 7. A perfect tree of height 4 has 15 nodes; a chain of 4 nodes is not balanced.' },
      { q: 'Why do databases use B-trees rather than AVL or red-black trees for on-disk indexes?', options: ['Many keys per node keep the tree a few levels deep, so a lookup reads few disk blocks', 'B-trees need no comparisons', 'AVL trees cannot store integers', 'B-trees are never rebalanced'], answer: 0, explain: 'A binary tree of a billion keys is about 30 levels deep, potentially 30 block reads. A B-tree with hundreds of keys per node needs about 4.' },
    ],
    practical: { task: 'Run the program. Which rotation case happens at node 10? (LL, RR, LR or RL)', accept: ['lr', 'lr at 10'], hint: 'Look at the line printed after "insert 7".', explain: '7 went into the right subtree of 10\'s left child 5: left then right, so LR: rotate 5 left, then 10 right, and 7 becomes the subtree root.' },
  }),

  L({
    id: 'm7-heap', title: 'Binary heaps and priority queues',
    summary: 'A heap is a complete binary tree stored in an array, with the minimum at the root. Insert and extract-min cost O(log n), build-heap O(n), and heapsort O(n log n).',
    prerequisites: ['m7-bintree', 'm3-arrays'],
    intro: [
      'A **priority queue** always hands out the smallest (or largest) item first, whatever order the items arrived in. Think of an emergency room: the most urgent patient goes next, not the first to arrive. Typical uses: the timer that expires next, the highest-priority task, the closest unvisited node in Dijkstra\'s shortest-path algorithm. A sorted array makes removing the minimum O(1) but inserting O(n); an unsorted array is the reverse. A **binary heap** makes both O(log n).',
      'A **min-heap / max-heap** is a binary tree with two rules. **Shape**: it is a **complete binary tree**, with every level full except possibly the last, which is filled from the left. **Order**: in a min-heap every node is ≤ its children, so the root holds the minimum; a max-heap reverses the comparison. Unlike a BST there is no left/right rule: the two children can be in either order. Because the tree is complete, it fits in a plain array with no pointers, levels stored left to right. For the node at index i, the parent is at `(i - 1) / 2`, the left child at `2 * i + 1` and the right child at `2 * i + 2` (integer division). The array 1 3 9 7 5 is the tree with root 1, children 3 and 9, and 7 and 5 below 3.',
      '**Insert** places the new value at the end of the array (keeping the shape) and runs a **sift-up**: while it is smaller than its parent, swap the two. **Extract-min** takes `a[0]`, moves the last element to the root, and runs a **sift-down**: while a child is smaller, swap with the smaller child. Each walks one root-to-leaf path, so both are O(log n). Reading the minimum without removing it is O(1).',
      '**Build-heap** turns any array into a heap by sifting down every non-leaf, from the last one (index n/2 − 1) back to the root. It looks like O(n log n), but most nodes sit near the bottom and can sift only a short way, so the total is O(n). **Heapsort** builds a heap, then repeatedly swaps the root with the heap\'s last element and sifts down in the shrunken heap: O(n log n) time, O(1) extra memory, not stable. A min-heap leaves the array in descending order; a max-heap gives ascending order. Heaps appear wherever "the smallest next" is needed: Dijkstra\'s and Prim\'s algorithms (m7-dijkstra), event-driven simulators, merging k sorted lists, keeping the top k items of a stream, and timer queues in event loops such as libuv (Node.js).',
    ],
    terms: [
      { term: 'Priority queue', meaning: 'An abstract type: insert items, remove the one with the smallest (or largest) key.' },
      { term: 'Min-heap / max-heap', meaning: 'Every parent ≤ / ≥ its children; the root holds the minimum / maximum.' },
      { term: 'Complete binary tree', meaning: 'All levels full except the last, which is filled from the left.' },
      { term: 'Sift-up', meaning: 'Swap a node with its parent while it is smaller (in a min-heap).' },
      { term: 'Sift-down', meaning: 'Swap a node with its smaller child while that child is smaller.' },
      { term: 'Build-heap', meaning: 'Sift down every non-leaf from the bottom up: O(n).' },
      { term: 'Heapsort', meaning: 'Build a heap, then repeatedly move the root to the end and sift down: O(n log n), in place.' },
    ],
    lab: { id: 'heap', caption: 'A min-heap (toggle to max-heap) shown as an array and as a tree, kept in sync. Insert a value to step through the sift-up swaps; extract-min moves the last element to the root and steps through the sift-down swaps. Build-heap and heapsort run on an array one step at a time.' },
    program: { note: 'Runs in the simulator. Watch heap[] in the variables panel: insert(1) lands at index 3 and sifts up twice, to index 1 and then to the root. Then a[] is turned into a heap in place and sorted.', code: `#include <stdio.h>

#define CAP 16

int heap[CAP];                   // a min-heap stored in an array
int n = 0;                       // number of elements in use

void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }

// move a[i] up while it is smaller than its parent
void sift_up(int *a, int i) {
    while (i > 0 && a[i] < a[(i - 1) / 2]) {
        swap(&a[i], &a[(i - 1) / 2]);
        i = (i - 1) / 2;
    }
}

// move a[i] down while a child is smaller; size = elements in use
void sift_down(int *a, int size, int i) {
    while (1) {
        int l = 2 * i + 1, r = 2 * i + 2, m = i;
        if (l < size && a[l] < a[m]) m = l;      // the smaller of the two children...
        if (r < size && a[r] < a[m]) m = r;
        if (m == i) return;                      // ...is not smaller than a[i]: done
        swap(&a[i], &a[m]);
        i = m;
    }
}

void insert(int x) {
    heap[n] = x;                 // add at the end (keeps the tree complete)
    sift_up(heap, n);
    n++;
}

int extract_min(void) {
    int min = heap[0];
    heap[0] = heap[n - 1];       // move the last element to the root
    n--;
    sift_down(heap, n, 0);
    return min;
}

void print(int *a, int size) {
    for (int i = 0; i < size; i++) printf("%d ", a[i]);
    printf("\\n");
}

int main(void) {
    insert(7); insert(3); insert(9); insert(1); insert(5);
    printf("heap array: "); print(heap, n);
    printf("extract: %d", extract_min());
    printf(" %d\\n", extract_min());
    printf("heap array: "); print(heap, n);

    int a[7] = { 9, 4, 7, 1, 8, 2, 6 };
    for (int i = 7 / 2 - 1; i >= 0; i--)        // build-heap: sift down every non-leaf, last first
        sift_down(a, 7, i);
    printf("built: "); print(a, 7);
    for (int end = 6; end > 0; end--) {          // heapsort: move the min to the end, shrink
        swap(&a[0], &a[end]);
        sift_down(a, end, 0);
    }
    printf("sorted (descending): "); print(a, 7);
    return 0;
}
` },
    internals: [
      '**Index math.** The formulas come from the level layout: level k occupies indexes 2ᵏ − 1 … 2ᵏ⁺¹ − 2. Some books use 1-based arrays, where the parent is i / 2 and the children are 2i and 2i + 1.',
      '**Smaller child.** Sift-down must swap with the SMALLER child. Swapping with the larger one would place it above the smaller sibling and break the order rule.',
      '**Build cost.** At most n/2ᵏ⁺¹ nodes have height k (measured in edges), and each sifts down at most k levels. The sum of n·k/2ᵏ⁺¹ over all k is at most n, so build-heap is O(n).',
      '**Sort.** Heapsort guarantees O(n log n) in the worst case, but its jumps through the array are less cache-friendly than quicksort. GCC\'s std::sort is an introsort: quicksort that switches to heapsort if the recursion gets too deep.',
      '**Change priority.** Decrease-key, or removing an arbitrary item, needs that item\'s index in the array, so real implementations store it in the item. Many Dijkstra implementations simply insert a second copy with the new priority and skip stale copies when they are extracted.',
      '**Alternatives.** Other structures do similar jobs: the Linux kernel uses a timer wheel for ordinary timeouts and a red-black tree for high-resolution timers, choices driven by their workloads.',
    ],
    experiments: [
      'In the lab, insert 7, 3, 9, 1, 5 one at a time (the program\'s order). Check that the array reads 1 3 9 7 5.',
      'In the lab, extract-min twice. Follow the last element as it moves to the root and sinks.',
      'In the lab, build a heap from 9 4 7 1 8 2 6 and count the swaps. (There are 4: one each for the nodes at indexes 2 and 1, two for the root.)',
      'In the lab, toggle to max-heap, run heapsort, and compare the final order with min-heap mode.',
      'In the program, add insert(2); after the five inserts and predict the next array printed. (It is 1 3 2 7 5 9: 2 starts at index 5 and swaps once with 9.)',
      'Turn the program into a max-heap by reversing the comparisons in sift_up and sift_down. Check that heapsort now gives ascending order.',
    ],
    debug: {
      brief: 'The values should come out in increasing order, but the program prints 1 3 6 7 2 8. Step through the extract-min that returns 3.',
      code: `#include <stdio.h>

int heap[16];
int n = 0;

void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }

void sift_up(int i) {
    while (i > 0 && heap[i] < heap[(i - 1) / 2]) {
        swap(&heap[i], &heap[(i - 1) / 2]);
        i = (i - 1) / 2;
    }
}

void sift_down(int i) {
    while (2 * i + 1 < n) {
        int c = 2 * i + 1;               // the left child
        if (heap[c] >= heap[i]) return;
        swap(&heap[i], &heap[c]);
        i = c;
    }
}

void insert(int x) { heap[n] = x; sift_up(n); n++; }

int extract_min(void) {
    int min = heap[0];
    heap[0] = heap[n - 1];
    n--;
    sift_down(0);
    return min;
}

int main(void) {
    insert(1); insert(6); insert(2); insert(8); insert(7); insert(3);
    while (n > 0) printf("%d ", extract_min());
    printf("\\n");
    return 0;
}
`,
      hint: 'When sift_down decides whether to move a value down, which of the node\'s children does it look at?',
      rootCause: 'sift_down compares only with the left child. After the first extract-min the array is 3 6 2 8 7: 3 is not larger than its left child 6, so sift_down stops, but its right child 2 is smaller. The order rule is broken at the root, so the next extract returns 3 instead of 2, and 2 stays below larger values until much later.',
      fix: 'Find the smaller child first: int c = 2 * i + 1; if (c + 1 < n && heap[c + 1] < heap[c]) c++; then swap only if heap[c] < heap[i].',
    },
    quiz: [
      { q: 'In an array-based heap, what is the parent index of index 5?', options: ['2', '3', '1', '4'], answer: 0, explain: '(5 − 1) / 2 = 2. The children of 2 are 2·2 + 1 = 5 and 6.' },
      { q: 'The min-heap array is 1 3 9 7 5. After inserting 2, what is the array?', options: ['1 3 2 7 5 9', '1 2 3 7 5 9', '1 3 9 7 5 2', '2 1 3 7 5 9'], answer: 0, explain: '2 goes to index 5; its parent at index 2 holds 9, so they swap. The new parent at index 0 holds 1, which is smaller, so sift-up stops.' },
      { q: 'The min-heap array is 1 3 9 7 5. After one extract-min, what is the array?', options: ['3 5 9 7', '3 7 9 5', '5 3 9 7', '3 9 7 5'], answer: 0, explain: '5 (the last element) moves to the root: 5 3 9 7. The smaller child is 3, so swap: 3 5 9 7. At index 1 the only child is 7, which is not smaller, so it stops.' },
      { q: 'What is the cost of build-heap on n elements?', options: ['O(n)', 'O(n log n)', 'O(log n)', 'O(n²)'], answer: 0, explain: 'Most nodes sit near the bottom and sift down only a short distance; the total work is bounded by n.' },
      { q: 'Which of these arrays is NOT a valid min-heap?', options: ['2 3 1', '1 5 2 6 7 3', '1 1 1', '1 3 2 4 5'], answer: 0, explain: 'In 2 3 1, the root 2 is larger than its right child 1. Equal keys are allowed, and siblings can be in any order.' },
    ],
    practical: { task: 'Run the program. What array does build-heap produce? (Type the numbers separated by spaces.)', accept: ['1 4 2 9 8 7 6', 'built: 1 4 2 9 8 7 6'], hint: 'The line that starts with "built:".', explain: 'Sifting down indexes 2, 1 and 0 in that order turns 9 4 7 1 8 2 6 into 1 4 2 9 8 7 6.' },
    revisitedIn: ['m7-dijkstra'],
  }),

  L({
    id: 'm7-trie', title: 'Tries (prefix trees) and longest-prefix match',
    summary: 'A trie stores strings one character per edge and answers prefix queries in O(L). Routers use binary tries over address bits for longest-prefix match.',
    prerequisites: ['m7-bintree', 'm3-strings', 'm3-struct'],
    intro: [
      'A **trie** (from re*trie*val, usually pronounced "try"), also called a prefix tree, stores a set of strings by their characters. Every edge stands for one character, and a word is a path that starts at the root. Words with a common prefix share that prefix\'s nodes: "car", "cart" and "cat" all go through c → a. A node does not store its own character; the character is which child slot it hangs from. In the simplest C version a node has an array `next[26]` indexed by `c - \'a\'`, plus an **end-of-word flag**. The flag is essential: after inserting "cart" the path c-a-r exists, but "car" is a stored word only if the node at the end of that path is marked.',
      '**Insert** walks the characters, creating missing nodes on the way, and marks the last node. **Search** walks the characters: it fails if an edge is missing, and otherwise succeeds only if the last node is marked. A **prefix query** walks the prefix, then visits the whole subtree below that node: every marked node there completes a word that starts with the prefix. That is autocomplete.',
      '**The cost depends on the key length L, not on how many words are stored**: O(L) for insert and search, with no hashing and no string comparisons. The price is memory. Each node in this lesson is 216 bytes (26 pointers, a flag and padding), and most of those pointers are NULL. A compressed trie, the **radix / Patricia tree**, merges chains of single-child nodes; other designs keep a short list or a small hash table of children.',
      'Real-world: IP routing (Modules 11 and 13). A router\'s forwarding table holds prefixes such as 10.0.0.0/8 and 10.1.0.0/16, and for every packet it must pick the **longest prefix** that matches the destination address: longest-prefix match. A **binary trie** over the address bits does this naturally. Walk the destination\'s bits from the most significant, one bit per level, remember the last node on the way that holds a route, and stop when the path ends. The last route remembered is the longest match. Linux\'s IPv4 routing table uses a compressed form of this idea (an LC-trie, in net/ipv4/fib_trie.c), and switch chips implement longest-prefix match in hardware.',
    ],
    terms: [
      { term: 'Trie', meaning: 'A tree in which each edge is one character and each stored string is a path from the root.' },
      { term: 'End-of-word flag', meaning: 'Marks nodes where a stored word ends, as opposed to nodes that are only part of a longer word.' },
      { term: 'Prefix query', meaning: 'Find every stored word that starts with a given prefix.' },
      { term: 'Radix / Patricia tree', meaning: 'A compressed trie in which chains of single-child nodes are merged into one edge.' },
      { term: 'Longest-prefix match (LPM)', meaning: 'Among all routes whose prefix matches an address, choose the one with the longest prefix.' },
      { term: 'Binary trie', meaning: 'A trie over bits: two children per node (0 and 1).' },
    ],
    lab: { id: 'trie', caption: 'Insert words, search for a word, or list the words that start with a prefix. Each step follows one character edge; when inserting, missing nodes are created on the way, and end-of-word nodes are marked. Search for a prefix of a stored word to see the difference between "the path exists" and "a word ends here".' },
    program: { realOnly: true, note: 'Runs in Real mode (struct + calloc). After the three inserts the trie has 6 nodes. Step into search(root, "ca"): walk reaches the node for "a", which exists but is not marked, so search returns false and the program prints 0.', code: `#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

#define ALPHA 26                 // lowercase 'a'..'z' only

struct tnode {
    struct tnode *next[ALPHA];   // one edge per possible next letter
    bool is_end;                 // does a word end exactly here?
};

struct tnode *new_node(void) {
    return calloc(1, sizeof(struct tnode));   // all children NULL, is_end false
}

void insert(struct tnode *root, const char *w) {
    struct tnode *t = root;
    for (; *w; w++) {
        int c = *w - 'a';
        if (t->next[c] == NULL) t->next[c] = new_node();   // create the missing edge
        t = t->next[c];
    }
    t->is_end = true;            // mark the last node
}

// follow the characters of s; NULL if some edge is missing
struct tnode *walk(struct tnode *t, const char *s) {
    for (; *s && t; s++)
        t = t->next[*s - 'a'];
    return t;
}

bool search(struct tnode *root, const char *w) {
    struct tnode *t = walk(root, w);
    return t != NULL && t->is_end;   // the path exists AND a word ends there
}

// print every word below t; buf holds the letters so far
void list(struct tnode *t, char *buf, int len) {
    if (t->is_end) { buf[len] = '\\0'; printf("  %s\\n", buf); }
    for (int c = 0; c < ALPHA; c++)
        if (t->next[c]) { buf[len] = 'a' + c; list(t->next[c], buf, len + 1); }
}

void destroy(struct tnode *t) {
    for (int c = 0; c < ALPHA; c++) if (t->next[c]) destroy(t->next[c]);
    free(t);
}

int main(void) {
    struct tnode *root = new_node();
    insert(root, "car");
    insert(root, "cat");
    insert(root, "cart");
    printf("cat: %d  ca: %d  cars: %d\\n", search(root, "cat"), search(root, "ca"), search(root, "cars"));
    char buf[16] = "car";
    printf("words starting with car:\\n");
    list(walk(root, "car"), buf, 3);
    printf("node size: %zu bytes\\n", sizeof(struct tnode));
    destroy(root);
    return 0;
}
` },
    internals: [
      '**Index.** `c = *w - \'a\'` assumes lowercase letters. Any other byte gives an index outside 0–25: an out-of-bounds access. Real code validates its input or uses a bigger alphabet (256 children for arbitrary bytes, which makes nodes much larger).',
      '**Allocate.** calloc zeroes the node, so all 26 pointers start as NULL and is_end as false (on Linux and all common platforms a null pointer is all-zero bits).',
      '**Memory.** The three words contain 10 characters, but sharing means only 6 nodes are needed. Still, 6 × 216 = 1296 bytes hold 10 bytes of text. Memory, not speed, is the usual reason to compress a trie.',
      '**Order.** list visits children in index order, a to z, so prefix queries return words in alphabetical order: a trie also sorts its keys.',
      '**Match.** Longest-prefix match, worked through: with routes 10.0.0.0/8 → A and 10.1.0.0/16 → B, the address 10.1.2.3 walks past the /8 node (remember A) and the /16 node (remember B), so B wins. For 10.2.0.1 the path leaves the /16 branch, so only A was remembered and A wins. A 0.0.0.0/0 default route sits at the root and is remembered first.',
      '**Compare.** A hash table and a trie both look up a key of length L in O(L) (hashing reads every character too), but only the trie answers prefix and ordered queries directly.',
    ],
    experiments: [
      'In the lab, insert car, cart and cat in that order. Count the nodes each insert creates (3, then 1, then 1).',
      'In the lab, search "car", then "ca". Both walks succeed, but only one ends on a marked node.',
      'In the lab, list the prefix "ca" (car, cart, cat), then the prefix "dog" (nothing: the walk fails at the first character).',
      'In the program, add insert(root, "ca"); and predict two things before running: the value search prints for "ca", and how many new nodes are created (none: only a flag changes).',
      'Write count_nodes(t) recursively and print count_nodes(root) * sizeof(struct tnode).',
      'Call list(root, buf, 0) to list every word, and check the order: car, cart, cat.',
    ],
    debug: {
      brief: 'Only "cart" and "dog" were inserted, yet search reports two other strings as found. Run it, then step through search(root, "car").',
      realOnly: true,
      code: `#include <stdio.h>
#include <stdlib.h>
#include <stdbool.h>

struct tnode {
    struct tnode *next[26];
    bool is_end;
};

void insert(struct tnode *root, const char *w) {
    struct tnode *t = root;
    for (; *w; w++) {
        int c = *w - 'a';
        if (t->next[c] == NULL) t->next[c] = calloc(1, sizeof(struct tnode));
        t = t->next[c];
    }
    t->is_end = true;
}

bool search(struct tnode *root, const char *w) {
    struct tnode *t = root;
    for (; *w; w++) {
        t = t->next[*w - 'a'];
        if (t == NULL) return false;
    }
    return true;
}

void destroy(struct tnode *t) {
    for (int c = 0; c < 26; c++) if (t->next[c]) destroy(t->next[c]);
    free(t);
}

int main(void) {
    struct tnode *root = calloc(1, sizeof(struct tnode));
    insert(root, "cart");
    insert(root, "dog");
    const char *q[] = { "cart", "dog", "cat", "car", "do" };
    for (int i = 0; i < 5; i++)
        printf("%-4s %s\\n", q[i], search(root, q[i]) ? "found" : "not found");
    destroy(root);
    return 0;
}
`,
      hint: 'When the loop finishes, what has search actually checked about the last node?',
      rootCause: 'search returns true whenever the path of characters exists. c-a-r exists because it is part of "cart", and d-o because it is part of "dog", but no word ends at either node. insert sets is_end, yet search never reads it, so "car" and "do" are reported as found.',
      fix: 'End search with return t->is_end; (t is non-NULL at that point), so a word is found only if it ends exactly at the last node.',
    },
    quiz: [
      { q: 'The words "tea", "ten" and "to" are inserted into an empty trie. How many nodes does it have, including the root?', options: ['6', '9', '8', '4'], answer: 0, explain: 'root, t, then e and o below t, then a and n below e: 6 nodes. Without sharing, the 8 characters would need 8 nodes plus the root.' },
      { q: 'Only "cart" is in a correct trie. What does search("car") return?', options: ['false', 'true', 'It crashes', 'It depends on the order of insertion'], answer: 0, explain: 'The path c-a-r exists, but its last node is not marked as the end of a word.' },
      { q: 'What does sizeof(struct tnode) give on x86-64 Linux?', code: `struct tnode {
    struct tnode *next[26];
    bool is_end;
};`, options: ['216', '209', '208', '27'], answer: 0, explain: '26 pointers × 8 = 208 bytes, plus 1 byte for the bool = 209, padded to 216 so that the next element of an array of nodes keeps its pointers 8-byte aligned.' },
      { q: 'A trie holds n words. What is the cost of searching for a word of length L?', options: ['O(L)', 'O(n)', 'O(log n)', 'O(n · L)'], answer: 0, explain: 'One edge per character, independent of n.' },
      { q: 'A routing table has 0.0.0.0/0 → C, 10.0.0.0/8 → A and 10.1.0.0/16 → B. Which route does longest-prefix match pick for 10.1.7.9?', options: ['B', 'A', 'C', 'None: no prefix matches exactly'], answer: 0, explain: 'All three prefixes match 10.1.7.9; the /16 is the longest, so B. For 192.168.1.1 only the default route matches, so C.' },
    ],
    practical: { task: 'Run the program. How many bytes is one trie node?', accept: ['216', '216 bytes'], hint: 'The line "node size: …".', explain: '26 × 8-byte pointers + 1-byte bool = 209, rounded up to a multiple of 8: 216.' },
  }),
];
