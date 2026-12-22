import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 7, status: 'ready' });

// m7-hash-probe split into two one-idea lessons: linear probing (insert and search walk the same probe path) and
// tombstones (how to delete without cutting that path). Programs store int keys with key % 8 as the hash, so every
// slot index printed is a plain number.
export const parts: Lesson[] = [
  L({
    id: 'm7-hash-probe.1', title: 'Linear probing',
    summary: 'With open addressing each slot holds one key. On a collision, insert tries the next slot, and search follows the same path.',
    prerequisites: ['m7-hash', 'm3-arrays'],
    intro: [
      'Chaining spends a pointer and a heap allocation on every entry. **Open addressing** stores the keys in the array itself: each slot holds at most one key. When a key\'s **home slot** `h % m` is taken, the table tries other slots in a fixed order, its **probe sequence**, until it finds a free one.',
      'The simplest order is **linear probing**: try i, then i + 1, i + 2, …, wrapping round to 0 after the last slot. Search follows exactly the same sequence. It stops when it finds the key, or when it reaches an EMPTY slot. **An EMPTY slot proves the key is absent**: had the key been inserted, insert would have stopped at that slot and used it.',
      'Linear probing suffers from **primary clustering**. Runs of occupied slots grow, and any key whose home is anywhere inside a run ends up at its end, making it longer still. Probes get expensive fast as the table fills, so open-addressing tables resize at a lower load factor than chained tables, for example when α would exceed 0.5.',
    ],
    terms: [
      { term: 'Open addressing', meaning: 'Collision handling in which all entries live in the table\'s array itself, one per slot.' },
      { term: 'Home slot', meaning: 'The slot a key\'s hash points at: h % m.' },
      { term: 'Probe sequence', meaning: 'The fixed order of slots tried for a key: the home slot, then the next candidates.' },
      { term: 'Linear probing', meaning: 'Probe sequence i, i+1, i+2, … (mod m).' },
      { term: 'Primary clustering', meaning: 'Occupied runs that grow and merge under linear probing, making probes longer.' },
    ],
    program: {
      note: 'The hash is key % 8, so the slot numbers are easy to check by hand. 10, 18 and 26 all have home slot 2: 18 probes once to slot 3, 26 twice to slot 4. search(26) walks 2, 3, 4 and finds it. search(42) has home 2 as well: it walks 2, 3, 4, 5 (all keys that are not 42) and stops at slot 6, which is EMPTY, so 42 is not in the table.',
      code: `#include <stdio.h>

#define M 8

int keys[M];
int used[M];                     // 0 = EMPTY, 1 = USED (globals start at 0)

// linear probing; assumes the key is new and the table is not full
void insert(int key) {
    int i = key % M, probes = 0;
    while (used[i]) {
        i = (i + 1) % M;         // next slot, wrapping around at the end
        probes++;
    }
    keys[i] = key;
    used[i] = 1;
    printf("insert %d -> slot %d (%d extra probes)\\n", key, i, probes);
}

int search(int key) {            // same path as insert; returns the slot or -1
    int i = key % M;
    for (int n = 0; n < M; n++) {
        if (!used[i]) return -1; // an EMPTY slot: the key would have been put here
        if (keys[i] == key) return i;
        i = (i + 1) % M;
    }
    return -1;
}

int main(void) {
    insert(10);                  // 10 % 8 = 2
    insert(18);                  // also 2: goes to 3
    insert(26);                  // also 2: goes to 4
    insert(5);
    printf("search 26 -> slot %d\\n", search(26));
    printf("search 42 -> slot %d\\n", search(42));
    return 0;
}
`,
    },
    internals: [
      '**Bound the search.** The `for (n = 0; n < M; n++)` bound in search matters: if every slot were USED, a search for a missing key would otherwise loop forever. Keeping the load factor below the limit (and resizing) prevents a full table in practice.',
      '**Count the probes.** Knuth\'s analysis gives about ½(1 + 1/(1 − α)²) probes for an unsuccessful search under linear probing: 2.5 at α = 0.5, but 50.5 at α = 0.9. Linear probing is still fast on real hardware because it reads neighboring slots of one array, often within the same 64-byte cache line; a chained table follows pointers to scattered heap nodes instead.',
      '**Other sequences.** Details (optional): two other probe sequences reduce clustering. **Quadratic probing** tries offsets 1, 4, 9, … (k²) from the home slot, so 10, 18, 26 land in slots 2, 3 and 6 instead of 2, 3, 4. **Double hashing** uses a second hash of the key as the step size, so keys with the same home slot follow different paths.',
    ],
    experiments: [
      'Example 1: insert 3, 11, 19 into an empty 8-slot table. All three have home slot 3, so they take slots 3, 4 and 5. Then insert 4: its home slot 4 is taken by 11, and slot 5 by 19, so 4 goes to slot 6. 4 never collided with a key of its own home, yet it probed twice: that is clustering.',
      'Example 2: insert 7 and then 15 (both home 7). 15 tries slot 7, then (7 + 1) % 8 = 0. The probe wraps round to the start of the array, and 15 lands in slot 0.',
      'Example 3: with 10, 18, 26, 5 in slots 2 to 5, search(42) (home 2) compares with 10, 18, 26 and 5 and stops at the EMPTY slot 6. That is 5 slots examined to learn that 42 is absent: an unsuccessful search pays for the whole cluster.',
      'In the program, add insert(2); after insert(5). Predict the slot first: slots 2, 3, 4 and 5 are taken, so 2 goes to slot 6 after 4 extra probes.',
    ],
    debug: {
      brief: 'insert(15) should wrap around to slot 0, but the program prints "insert 15 -> slot 8" in an 8-slot table. The simulator warns about out-of-bounds accesses. Step through insert(15).',
      code: `#include <stdio.h>

#define M 8

int keys[M];
int used[M];

void insert(int key) {
    int i = key % M;
    while (used[i]) i = i + 1;   // try the next slot
    keys[i] = key;
    used[i] = 1;
    printf("insert %d -> slot %d\\n", key, i);
}

int main(void) {
    insert(6);
    insert(7);
    insert(15);                  // 15 % 8 = 7
    return 0;
}
`,
      hint: 'Slot 7 is the last one. What index does i + 1 give after it?',
      rootCause: 'The probe step i = i + 1 never wraps. 15 has home slot 7, which holds 7, so i becomes 8: used[8] and keys[8] are past the end of both arrays, which is undefined behavior. The probe sequence must continue at slot 0.',
      fix: 'Wrap with the table size: i = (i + 1) % M;',
    },
    quiz: [
      { q: 'M = 8, hash = key % 8, linear probing, empty table. Insert 3, 11, 19 and then 4. Which slot does 4 get?', options: ['6', '4', '5', '7'], answer: 0, explain: '3, 11, 19 fill slots 3, 4, 5. The home slot of 4 is 4 (taken), then 5 (taken), then 6.' },
      { q: 'A search for a key that is not in the table stops when…', options: ['it reaches an EMPTY slot, or has checked every slot', 'it reaches the first slot holding a different key', 'it reaches the end of the array', 'it has made 2 probes'], answer: 0, explain: 'A different key only means "keep going"; the probe wraps around at the end of the array; only an EMPTY slot (or a full lap) proves absence.' },
      { q: 'Using ½(1 + 1/(1 − α)²) for an unsuccessful search under linear probing, roughly how many probes are needed at α = 0.9?', options: ['About 50', 'About 2.5', 'About 10', 'About 1'], answer: 0, explain: '1/(0.1)² = 100, so ½(1 + 100) = 50.5. At α = 0.5 it is ½(1 + 4) = 2.5. This is why open-addressing tables resize early.' },
      { q: 'With M = 8 and linear probing, slot 7 holds 7. Which slot does 15 take?', options: ['0', '8', '6', 'None: insert fails'], answer: 0, explain: 'The next slot after 7 is (7 + 1) % 8 = 0. There is no slot 8 in an 8-slot table.' },
    ],
    practical: { task: 'Run the program. How many extra probes did insert 26 need?', accept: ['2', 'two'], hint: 'Read the line "insert 26 -> slot …".', explain: 'Home slot 2 holds 10 and slot 3 holds 18, so 26 lands in slot 4 after 2 extra probes.' },
  }),

  L({
    id: 'm7-hash-probe.2', title: 'Tombstones: deleting without breaking search',
    summary: 'Delete marks the slot DELETED instead of EMPTY, so searches keep probing past it and inserts can reuse it.',
    prerequisites: ['m7-hash-probe.1'],
    intro: [
      'Deleting from a linearly probed table is tricky. If delete simply marks a slot EMPTY, every key placed after it on the same probe path becomes unreachable. A later search stops at the new hole and wrongly reports "absent".',
      'The fix is a **tombstone**: a third **slot state**, DELETED, next to EMPTY and USED. The rule: **search walks past a tombstone, insert may reuse it**. Search never compares a tombstone\'s key.',
      'Tombstones lengthen searches, so they count toward the load factor. A resize performs a **rehash**: it rebuilds the table by inserting only the live (USED) keys, which removes every tombstone at once.',
    ],
    terms: [
      { term: 'Tombstone', meaning: 'A DELETED marker: the slot is free for insert, but search must continue past it.' },
      { term: 'Slot state', meaning: 'EMPTY (never used), USED (holds a key) or DELETED (a tombstone).' },
      { term: 'Rehash', meaning: 'Rebuild the table from its live keys only, which drops all tombstones.' },
    ],
    program: {
      note: '10, 18 and 26 all have home slot 2 and sit in slots 2, 3, 4. delete(18) turns slot 3 into a tombstone X. Step through search(26): it passes the X in slot 3 and finds 26 in slot 4. Then insert(34), home slot 2 again, reuses the tombstone in slot 3.',
      code: `#include <stdio.h>

#define M 8
enum { EMPTY, USED, DELETED };   // DELETED is a tombstone: "something was here, keep probing"

int keys[M];
int state[M];                    // globals start at 0 = EMPTY

void insert(int key) {           // assumes the key is new; EMPTY and DELETED can both be reused
    int i = key % M;
    while (state[i] == USED) i = (i + 1) % M;
    keys[i] = key;
    state[i] = USED;
}

int search(int key) {            // returns the slot holding key, or -1
    int i = key % M;
    for (int n = 0; n < M; n++) {
        if (state[i] == EMPTY) return -1;               // only a truly empty slot ends the search
        if (state[i] == USED && keys[i] == key) return i;
        i = (i + 1) % M;                                // another key, or a tombstone: keep going
    }
    return -1;
}

void delete(int key) {
    int i = search(key);
    if (i >= 0) state[i] = DELETED;                     // NOT EMPTY: that would cut the probe path
}

void show(void) {                // a key, '.' for EMPTY, 'X' for a tombstone
    for (int i = 0; i < M; i++) {
        if (state[i] == USED) printf("%d ", keys[i]);
        else printf(state[i] == DELETED ? "X " : ". ");
    }
    printf("\\n");
}

int main(void) {
    insert(10);                  // 10, 18 and 26 all have home slot 2
    insert(18);
    insert(26);
    show();
    delete(18);
    show();
    printf("search 26 -> slot %d\\n", search(26));
    insert(34);                  // home slot 2 again: reuses the tombstone in slot 3
    show();
    return 0;
}
`,
    },
    internals: [
      '**Three rules.** Search stops only at EMPTY. Insert may write into EMPTY or DELETED. Keys are compared only in USED slots: a tombstone still holds the old key\'s bytes, which must be ignored.',
      '**Insert safely.** This insert reuses the first non-USED slot it meets, which is safe only because the program never inserts a key that is already present. A complete insert first searches to the end of the probe path (the key may sit beyond a tombstone), and only if it is absent writes into the first tombstone or empty slot it passed.',
      '**Rebuild in time.** Without resizing, tombstones can pile up until no slot is EMPTY. Then every unsuccessful search walks all M slots, and only the n < M bound stops it. Counting tombstones in the load factor triggers the rebuild before that happens.',
    ],
    experiments: [
      'Example 1: slots 3, 4, 5 hold 3, 11, 19 (all home 3). delete(11) with a tombstone leaves 3 X 19. search(19) checks slot 3 (key 3), skips the X in slot 4, and finds 19 in slot 5.',
      'Example 2: the same table, but delete marks slot 4 EMPTY: 3 . 19. search(19) checks slot 3, reaches the EMPTY slot 4 and returns -1, although 19 is still in slot 5.',
      'Example 3: the table 10 X 26 (slots 2, 3, 4). insert(34), home 2: slot 2 is USED and slot 3 is DELETED, so 34 is written there and the table becomes 10 34 26. The tombstone is gone, and search(34) finds 34 on its second probe.',
      'In the program, add printf("search 18 -> slot %d\\n", search(18)); after the search 26 line. Predict: the search passes 10, the X and 26, then stops at the EMPTY slot 5 and prints -1.',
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
      { q: 'Why can\'t delete simply mark the slot EMPTY?', options: ['Searches for keys placed later on the same probe path would stop at the hole and miss them', 'EMPTY slots cannot be reused by insert', 'It would change the hash function', 'It would make the load factor negative'], answer: 0, explain: 'Search treats EMPTY as "the key cannot be further along". A tombstone keeps the path connected.' },
      { q: 'In the program, which slot does insert(34) use?', options: ['3', '2', '5', '4'], answer: 0, explain: 'Home slot 2 holds 10 (USED); slot 3 is a tombstone, which insert may reuse.' },
      { q: 'What does search do when it reaches a DELETED slot?', options: ['Skips it and probes the next slot, without comparing its key', 'Stops and returns -1', 'Returns that slot', 'Compares the key stored there'], answer: 0, explain: 'A tombstone means "something was here once": keys further along may depend on it, and its old key must not match.' },
      { q: 'An 8-slot table holds 2 live keys and 4 tombstones. It is rebuilt into a new table from its live keys. How many tombstones does the new table have?', options: ['0', '4', '2', '6'], answer: 0, explain: 'A rebuild inserts only USED keys into an all-EMPTY array, so every tombstone disappears.' },
    ],
    practical: { task: 'Run the program. What does the line "search 26 -> slot …" print as the slot number?', accept: ['4', 'slot 4'], hint: 'The search passes 10 in slot 2 and the tombstone in slot 3.', explain: '26 was never moved: it is still in slot 4, and the tombstone in slot 3 lets search reach it.' },
  }),
];
