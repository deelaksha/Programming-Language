import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-hash split into two one-idea lessons: the hash function (key -> number -> bucket index) and separate chaining
// (a linked list per bucket). Hashes use unsigned arithmetic so wrap-around is defined; every program prints bucket
// indexes and hash values of fixed strings, never anything derived from pointers.
export const parts: Lesson[] = [
  L({
    id: 'm7-hash.1', title: 'The hash function: from key to bucket',
    summary: 'A hash function turns a key into a number, and h % m folds that number into one of m bucket indexes.',
    prerequisites: ['m7-slist', 'm7-complexity', 'm3-strings', 'm3-struct'],
    intro: [
      'Finding a key in an unsorted array or a linked list means checking one element after another: O(n). A **hash table** aims for O(1) on average. It computes an array position straight from the key and looks only there. The array\'s slots are called **buckets**.',
      'The computation is the **hash function**. A classic one for strings starts with `h = 0` and, for every byte `c` of the key, computes `h = h * 31 + c`. The result is a large number, so `index = h % m` folds it into the range 0 … m−1, where m is the number of buckets. The rule that makes it work: **equal keys always give equal hashes**, so a key is always looked for in the bucket where it was stored.',
      'Use `unsigned` arithmetic. Long keys make h larger than an unsigned int can hold. Unsigned arithmetic then does a **wrap-around** modulo 2³², which C defines, and the result is never negative. With a signed `int`, the same overflow is undefined behavior.',
      'Different keys can land in the same bucket: a **collision**. With this hash, "ab" and "bC" both give 3105 (97·31 + 98 = 98·31 + 67). Collisions cannot be avoided: there are far more possible keys than buckets. The next part shows how a table keeps colliding keys apart.',
    ],
    terms: [
      { term: 'Hash function', meaning: 'Turns a key into a number. Equal keys must always give equal numbers.' },
      { term: 'Bucket', meaning: 'One slot of the hash table\'s array. index = h % m picks one.' },
      { term: 'Collision', meaning: 'Two different keys mapping to the same bucket.' },
      { term: 'Wrap-around', meaning: 'Unsigned arithmetic keeps only the low 32 bits of an unsigned int result: it is computed modulo 2³².' },
    ],
    program: {
      note: 'Step into hash("lo"): h becomes 108 after \'l\', then 108·31 + 111 = 3459 after \'o\', and 3459 % 8 = 3. The last two lines show a collision: "ab" and "bC" are different keys with the same h, so they get the same bucket.',
      code: `#include <stdio.h>

#define NBUCKETS 8

// h = h*31 + c over the key's bytes (unsigned: wraps mod 2^32, never negative)
unsigned hash(const char *s) {
    unsigned h = 0;
    for (; *s; s++)
        h = h * 31 + (unsigned char)*s;
    return h;
}

int main(void) {
    const char *keys[] = { "lo", "eth0", "eth1", "ab", "bC" };
    for (int k = 0; k < 5; k++) {
        unsigned h = hash(keys[k]);
        printf("%-4s h = %7u  bucket %u\\n", keys[k], h, h % NBUCKETS);
    }
    return 0;
}
`,
    },
    internals: [
      '**Read the byte.** `(unsigned char)*s`: plain `char` is signed on x86-64 Linux with gcc, so bytes from 0x80 to 0xFF (for example the UTF-8 bytes of "é") would be read as negative numbers. Converting to `unsigned char` gives 0–255, and the unsigned accumulator keeps the whole computation non-negative.',
      '**Mix.** Why 31? It is odd, so earlier characters keep influencing the result, and `h * 31` is cheap (`(h << 5) - h`). Java\'s String.hashCode uses the same formula. Production tables use stronger functions (SipHash, xxHash, MurmurHash); this one is chosen because you can follow it by hand.',
      '**Fold.** When m is a power of two, `h % m` keeps only the low bits of h: it equals `h & (m - 1)`. With m = 8 only the lowest 3 bits of h choose the bucket, so the hash must mix every character into those bits. Multiplying by an odd number and adding does that.',
    ],
    experiments: [
      'Example 1: "lo" (\'l\' = 108, \'o\' = 111). h = 0·31 + 108 = 108, then 108·31 + 111 = 3459. 3459 % 8 = 3, so "lo" goes to bucket 3.',
      'Example 2: "eth0" has h = 3123639 and "eth1" has h = 3123640. The last characters differ by 1, so the hashes differ by 1. 3123639 % 8 = 7 and 3123640 % 8 = 0: two similar names, two different buckets.',
      'Example 3: "Aa" gives 65·31 + 97 = 2112 and "BB" gives 66·31 + 66 = 2112. Same hash, so the same bucket (2112 % 8 = 0) whatever m is: a collision that no table size can separate.',
      'Change NBUCKETS to 16 and run. "eth1" (h = 3123640) moves from bucket 0 to bucket 8, while "lo" stays in 3 (3459 % 16 = 3). The bucket depends on m as well as on h.',
    ],
    debug: {
      brief: 'This program counts how many keys fall into each bucket. It works for the plain ASCII names, but stops with an error on the last key. Run it and read the bucket numbers it prints.',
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
      { q: 'With h = h*31 + c and m = 8, which bucket does the key "lo" go to? (\'l\' = 108, \'o\' = 111)', options: ['3', '0', '7', '5'], answer: 0, explain: 'h = 108·31 + 111 = 3459, and 3459 % 8 = 3. The program prints the same.' },
      { q: 'Why can a hash table never avoid collisions completely?', options: ['There are far more possible keys than buckets, so some keys must share a bucket', 'Because 31 is a prime number', 'Because unsigned arithmetic wraps around', 'Because strcmp is slow'], answer: 0, explain: 'Infinitely many strings, m buckets: by the pigeonhole principle some different keys get the same index.' },
      { q: 'Why does the hash use `unsigned` and `(unsigned char)*s`?', options: ['So h never becomes negative and overflow wraps in a defined way', 'To make the hash faster than with int', 'Because % only works on unsigned numbers', 'To make every key get a different bucket'], answer: 0, explain: 'Signed char bytes above 0x7F are negative on x86-64 Linux, signed overflow is undefined, and a negative h % m is negative. Unsigned avoids all three.' },
      { q: 'What does this print?', code: `unsigned h = 0;
const char *s = "BB";
for (; *s; s++) h = h * 31 + (unsigned char)*s;
printf("%u %u\\n", h, h % 8);`, options: ['2112 0', '2112 8', '132 4', '66 2'], answer: 0, explain: '\'B\' = 66: h = 66, then 66·31 + 66 = 2112, and 2112 % 8 = 0. "Aa" gives the same 2112.' },
    ],
    practical: { task: 'Run the program. Which bucket does "eth0" go to?', accept: ['7', 'bucket 7'], hint: 'Read the eth0 line.', explain: 'hash("eth0") = 3123639, and 3123639 % 8 = 7.' },
  }),

  L({
    id: 'm7-hash.2', title: 'Separate chaining',
    summary: 'Each bucket heads a linked list of the keys that hash to it. Insert pushes onto that chain; search walks only that chain.',
    prerequisites: ['m7-hash.1'],
    intro: [
      '**Separate chaining** handles collisions by making each bucket the head of a linked list, its **chain**. All keys with index i live in chain i. Insert computes the index and pushes a new node on the front of that chain. Search computes the index and walks only that chain, comparing the full key with strcmp, so equal hashes never mix up different keys. Delete unlinks the node from its chain and frees it.',
      'The cost depends on chain length. The **load factor** α = n / m (entries divided by buckets) is the average chain length. **Keep α below a limit** (0.75 is common) and an operation touches about 1 + α nodes on average: O(1).',
      'When an insert would push α past the limit, the table **resizes**. It allocates twice as many buckets and moves every entry, which is called **rehashing**: `h % m` changes when m changes. One resize costs O(n), but doubling makes resizes rare. Averaged over all inserts the cost is still O(1): **amortized O(1)**.',
      'The worst case is still O(n). If every key lands in the same bucket (a poor hash function, or keys chosen on purpose to collide), the table becomes one long linked list. A real use: an Ethernet switch looks up the destination MAC address of every frame in its forwarding database (**FDB**), which the Linux bridge keeps in a kernel hash table.',
    ],
    terms: [
      { term: 'Separate chaining', meaning: 'Handling collisions by keeping a linked list (chain) of entries in each bucket.' },
      { term: 'Load factor (α)', meaning: 'Entries divided by buckets: the average chain length.' },
      { term: 'Rehashing', meaning: 'Moving every entry into a new, larger bucket array, recomputing h % m for the new m.' },
      { term: 'Amortized O(1)', meaning: 'Rare expensive operations (a resize) spread over many cheap ones average out to constant time each.' },
      { term: 'FDB', meaning: 'Forwarding database: a switch\'s table from (VLAN, MAC address) to output port.' },
    ],
    program: {
      note: 'Step the insert loop: "ab" goes to bucket 1, then "bC" (same hash, 3105) is pushed in front of it, so chain 1 reads bC, ab. search("ab") computes bucket 1 and walks that chain only: bC (no match), then ab. search("xy") walks an empty chain and returns NULL. The last loop frees every node; it saves next before free, because a freed node must not be read.',
      code: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define NBUCKETS 8

struct entry { const char *key; int value; struct entry *next; };
struct entry *table[NBUCKETS];           // globals start as NULL: every chain empty

unsigned hash(const char *s) {
    unsigned h = 0;
    for (; *s; s++) h = h * 31 + (unsigned char)*s;
    return h;
}

struct entry *search(const char *key) {  // walk only the key's own chain
    for (struct entry *e = table[hash(key) % NBUCKETS]; e; e = e->next)
        if (strcmp(e->key, key) == 0) return e;
    return NULL;
}

int main(void) {
    const char *keys[] = { "eth0", "lo", "ab", "bC" };   // "ab" and "bC" both hash to 3105
    for (int k = 0; k < 4; k++) {        // insert: push a new node on the front of its chain
        struct entry *e = malloc(sizeof *e);
        if (e == NULL) return 1;
        unsigned i = hash(keys[k]) % NBUCKETS;
        e->key = keys[k];
        e->value = 10 * (k + 1);
        e->next = table[i];
        table[i] = e;
    }
    for (int i = 0; i < NBUCKETS; i++) {
        if (table[i] == NULL) continue;
        printf("bucket %d:", i);
        for (struct entry *e = table[i]; e; e = e->next) printf(" %s=%d", e->key, e->value);
        printf("\\n");
    }
    printf("ab -> %d, xy -> %s\\n", search("ab")->value, search("xy") ? "found" : "missing");
    for (int i = 0; i < NBUCKETS; i++)   // free every node of every chain
        while (table[i]) {
            struct entry *next = table[i]->next;
            free(table[i]);
            table[i] = next;
        }
    return 0;
}
`,
    },
    internals: [
      '**Insert.** This insert assumes each key is new. A complete insert first searches the chain, and if the key is there it updates the value instead of adding a duplicate. Pushing on the front is O(1) and needs no walk to the end of the chain.',
      '**Delete.** Use a pointer to a link: `struct entry **pp = &table[i]; while (*pp && strcmp((*pp)->key, key) != 0) pp = &(*pp)->next;` leaves pp pointing at the link (table[i] itself or some node\'s next field) that points at the entry. Then `struct entry *dead = *pp; *pp = dead->next; free(dead);` unlinks the first node of a chain and a middle node with the same code.',
      '**Search and resize.** An unsuccessful search walks a whole chain: α nodes on average; a successful one checks about 1 + α/2. With power-of-two sizes, doubling from 8 to 16 buckets adds one bit to the index, so each entry either stays at index i or moves to i + 8.',
      '**Memory.** Each entry is its own malloc, and the nodes of one chain can be anywhere in the heap. Details (optional): on x86-64 sizeof(struct entry) here is 24 bytes (an 8-byte key pointer, a 4-byte int plus 4 bytes of padding, an 8-byte next pointer).',
    ],
    experiments: [
      'Example 1: inserting "ab" then "bC". Both go to bucket 1. "ab" is pushed first, so chain 1 is ab. Then "bC" is pushed on the front: chain 1 becomes bC → ab. search("ab") compares with "bC" (no), then "ab" (yes): two comparisons.',
      'Example 2: load factor. 6 entries in 8 buckets is α = 0.75. A seventh insert would make it 7/8 = 0.875, above the limit, so the table doubles to 16 buckets and rehashes every entry. "eth1" (h = 3123640) is in bucket 0 of 8 and in bucket 8 of 16.',
      'Example 3: NBUCKETS = 1. Every key hashes to bucket 0, so the table is a single linked list: search walks all n entries, O(n). The hash function decides how well a table spreads keys; m = 1 removes the spreading entirely.',
      'In the program, add "Aa" and "BB" to keys (and loop to 6). Predict first: both hash to 2112, bucket 0, so chain 0 reads BB=60 Aa=50.',
    ],
    debug: {
      brief: 'This program builds a chain of three nodes and frees it. In the simulator it prints "chain freed" but warns while freeing; gcc -Wall warns "pointer \'e\' used after \'free\'", and the gcc build crashed with a segmentation fault before printing anything on our test machine. Step through the free loop.',
      code: `#include <stdio.h>
#include <stdlib.h>

struct entry { int value; struct entry *next; };

int main(void) {
    struct entry *chain = NULL;
    for (int k = 1; k <= 3; k++) {       // build a chain of three nodes
        struct entry *e = malloc(sizeof *e);
        if (e == NULL) return 1;
        e->value = k;
        e->next = chain;
        chain = e;
    }
    for (struct entry *e = chain; e != NULL; e = e->next)   // free the chain
        free(e);
    printf("chain freed\\n");
    return 0;
}
`,
      hint: 'When does the loop read e->next: before or after free(e)?',
      rootCause: 'The for loop runs free(e) and then its step e = e->next, which reads the next field of a node that has just been freed: use after free, undefined behavior. glibc\'s allocator writes its own bookkeeping into freed blocks, so the value read can be garbage, which is how the gcc build crashed.',
      fix: 'Save the link before freeing: while (chain) { struct entry *next = chain->next; free(chain); chain = next; }',
    },
    quiz: [
      { q: 'The keys "Aa" and "BB" both hash to 2112. What does a chained table do when both are inserted?', options: ['Both are stored in the same bucket\'s chain; search tells them apart with strcmp', 'The second insert overwrites the first', 'The table resizes immediately', 'The second key is stored in the next bucket'], answer: 0, explain: 'A collision is normal. Search compares the full keys along the chain. Moving to the next bucket is what open addressing does (next lesson).' },
      { q: 'A chained table has 8 buckets, holds 6 entries, and resizes when the load factor would exceed 0.75. What happens on the next insert of a new key?', options: ['The table doubles to 16 buckets and every entry is rehashed', 'The new key is rejected', 'Only the new key goes into a new bucket 8', 'Nothing special: chains can grow without limit, so it never resizes'], answer: 0, explain: '7/8 = 0.875 > 0.75, so the table grows. Every entry must be rehashed because index = h % m depends on m.' },
      { q: '"eth1" has h = 3123640 and sits in bucket 0 of an 8-bucket table. In which bucket is it after the table doubles to 16 buckets?', options: ['8', '0', '1', '16'], answer: 0, explain: '3123640 % 16 = 8. With power-of-two sizes an entry either stays at i or moves to i + 8.' },
      { q: 'What is the worst-case cost of a search in a chained hash table holding n keys?', options: ['O(n)', 'O(1)', 'O(log n)', 'O(n²)'], answer: 0, explain: 'If all n keys collide into one bucket, search walks a chain of n nodes. O(1) is the average case with a good hash and a bounded load factor.' },
    ],
    practical: { task: 'Run the program. Which bucket holds two entries?', accept: ['1', 'bucket 1'], hint: 'Look for the line with two key=value pairs.', explain: '"ab" and "bC" both hash to 3105, and 3105 % 8 = 1, so chain 1 holds bC=40 and ab=30.' },
    revisitedIn: ['m7-hash-probe'],
  }),
];
