import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 2, status: 'ready' });

// m2-cache split into two one-idea parts, each built around the parent's cache lab.
// Architecture comes before the C course: the C programs are optional models, and each note says so.
export const parts: Lesson[] = [
  L({
    id: 'm2-cache.1', title: 'Cache line',
    summary: 'A cache keeps copies of memory in fixed-size blocks called cache lines, 64 bytes on x86-64.',
    prerequisites: ['m2-memory', 'm2-buses'],
    intro: [
      'A core can run several instructions in the time of one nanosecond, but reading main memory (DRAM) takes on the order of 100 ns. To hide that gap, the CPU keeps copies of recently used memory in small, fast memories called **caches**: **L1** (smallest and fastest), **L2** (bigger, a bit slower) and usually a large **L3** shared by all cores. Their sizes vary from CPU to CPU.',
      'A cache does not store single bytes. It stores **cache lines**: aligned blocks of memory, 64 bytes on x86-64. When the CPU needs one byte that is not in the cache, it fetches the whole 64-byte line that contains it. **Aligned** means a line always starts at an address that is a multiple of 64, so bytes 0–63 are one line, 64–127 the next, and so on.',
      'Fetching a whole line pays off because programs tend to use data next to what they just used (**spatial locality**) and to use the same data again soon (**temporal locality**). After one slow fetch, the next bytes of the same line are already close at hand.',
    ],
    terms: [
      { term: 'Cache', meaning: 'Small, fast memory holding copies of recently used data from a slower memory.' },
      { term: 'L1 / L2 / L3', meaning: 'Cache levels, smallest and fastest first. L3 is usually shared by all cores.' },
      { term: 'Cache line', meaning: 'The block a cache stores and fetches as one unit: 64 aligned bytes on x86-64.' },
      { term: 'Aligned', meaning: 'Starting at an address that is a multiple of the block size.' },
      { term: 'Spatial locality', meaning: 'Using data near data that was just used.' },
      { term: 'Temporal locality', meaning: 'Using the same data again soon.' },
    ],
    lab: { id: 'm2-cache', props: { lineSize: 16, sets: 8, ways: 1, preset: 'conflict' }, caption: 'Choose "sequential ints": 16 four-byte numbers stored one after another. With 16-byte lines, one access misses and the next three hit, because the miss brought in the whole line. Then set line bytes to 32 and count the misses again. (The lab uses small lines so they fit on screen; x86-64 uses 64-byte lines.)' },
    program: {
      code: `#include <stdio.h>\n\n// Which 64-byte cache line holds each byte address, and where inside it?\nint main(void) {\n    int addrs[6] = {0, 4, 60, 63, 64, 200};\n    for (int i = 0; i < 6; i++) {\n        int a = addrs[i];\n        printf("address %3d: line %d, offset %2d\\n", a, a / 64, a % 64);\n    }\n    // 32 four-byte numbers stored one after another from address 0\n    int last = -1, lines = 0;\n    for (int i = 0; i < 32; i++) {\n        int line = (4 * i) / 64;\n        if (line != last) { lines++; last = line; }\n    }\n    printf("32 numbers in a row touch %d lines\\n", lines);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: just run it and read the output. The first six lines show which line each address falls in (address ÷ 64) and its position inside that line (the remainder). Addresses 0 to 63 share line 0; 64 starts line 1. The last line shows that 32 four-byte numbers (128 bytes) fill exactly two lines, so reading them all needs only two fetches from memory.',
    },
    internals: [
      'With 64-byte lines, the low 6 bits of an address (2⁶ = 64) say which byte inside the line is wanted: this is the **offset**. The remaining high bits identify the line itself. Line number = address ÷ 64, offset = address mod 64.',
      'A line is fetched from the next level (L2, L3 or DRAM) as one unit, and caches between levels also move whole lines. Writes work on lines too: most CPU caches are **write-back**, so a write changes the cached copy and the line is written to memory later, when it is thrown out of the cache.',
      'Details (optional): on x86-64 Linux, `getconf LEVEL1_DCACHE_LINESIZE` prints the L1 data-cache line size (64), and /sys/devices/system/cpu/cpu0/cache/ lists each cache level with its size. Sizes and speeds differ between CPU models; roughly, L1 takes a few cycles, L2 around ten, L3 a few tens, and DRAM on the order of 100 ns. Measure on your own machine rather than trusting a table.',
    ],
    experiments: [
      'Example 1: Byte 10 and byte 50 are both in line 0 (10 ÷ 64 = 0 and 50 ÷ 64 = 0). Reading byte 10 first is a miss that fetches bytes 0–63; reading byte 50 next finds it already cached.',
      'Example 2: Byte 63 is in line 0 and byte 64 is in line 1. They are neighbours in memory, but a value that covers both (bytes 60–67, say) needs two lines to be fetched.',
      'Example 3: 16 four-byte numbers stored one after another take exactly 64 bytes. If they start at a multiple of 64, they fill one line: reading all 16 costs one miss and 15 hits.',
      'In the lab, with "sequential ints" and 16-byte lines, there are 4 misses for 16 accesses. With 32-byte lines, how many? Why?',
    ],
    debug: {
      brief: 'A record of 64 bytes is read in one go, but the CPU counts two cache-line fetches for it, not one. The record starts at address 0x1030. Why two?',
      hint: 'Write down the first and last byte of the record and divide each by 64 (0x40).',
      rootCause: 'The record covers bytes 0x1030–0x106F. Lines start at multiples of 0x40, so the first part (0x1030–0x103F) is in the line 0x1000–0x103F and the rest (0x1040–0x106F) is in the next line. Because the record is not aligned to 64 bytes, it straddles two lines and costs two fetches.',
      fix: 'Place the record at an address that is a multiple of 64 (for example 0x1040). Then it fits in exactly one line.',
    },
    quiz: [
      { q: 'On x86-64, how big is a cache line?', options: ['64 bytes', '1 byte', '4 KiB', '8 bytes'], answer: 0, explain: 'x86-64 caches store and fetch aligned 64-byte blocks.' },
      { q: 'A program reads the byte at 0x1000 (a miss), then the byte at 0x1010. Lines are 64 bytes. Is the second read a hit?', options: ['Yes: 0x1010 is in the same line, 0x1000–0x103F', 'No: every byte is fetched separately', 'Only if there is an L3 cache', 'No: the cache only keeps the byte that was asked for'], answer: 0, explain: 'The first miss fetched the whole line, bytes 0x1000 to 0x103F.' },
      { q: 'With 64-byte lines, how many bits of an address give the position inside the line?', options: ['6', '64', '8', '12'], answer: 0, explain: '2⁶ = 64, so the low 6 bits are the offset.' },
      { q: 'Why does fetching a whole line help most programs?', options: ['Programs often use nearby data next (spatial locality)', 'DRAM can only send 64 bytes at once, by law', 'It makes the cache bigger', 'It stops other cores reading the data'], answer: 0, explain: 'After one slow fetch, the following accesses to the same line are fast.' },
    ],
    practical: { task: 'With 64-byte cache lines, how many 4-byte numbers fit in one line? (number)', accept: ['16', 'sixteen'], hint: '64 ÷ 4.', explain: '64 / 4 = 16, so reading numbers in a row misses about once every 16 (before the hardware prefetches ahead).' },
  }),

  L({
    id: 'm2-cache.2', title: 'Hit or miss',
    summary: 'An address is split into tag, index and offset to find its line; a hit is fast, and misses are compulsory, capacity or conflict misses.',
    prerequisites: ['m2-cache.1'],
    intro: [
      'A **hit** means the line is already in the cache: fast. A **miss** means it must be fetched from the next level: slow. Misses come in three kinds. **Compulsory**: the first time a line is touched. **Capacity**: the program uses more data than the cache can hold. **Conflict**: several lines compete for the same place even though the cache is not full.',
      'Where can a line be stored? The cache is divided into **sets**. An address is split into three fields: the **offset** (low bits, the byte inside the line, as in the previous part), the **index** (the next bits, which choose the set) and the **tag** (the remaining high bits, stored next to the line to remember which block of memory it holds). A lookup goes to the set chosen by the index and compares the tag.',
      'Each set has one or more slots, called **ways**. A **direct-mapped** cache has one way per set, so two lines with the same index cannot be cached together. An **N-way set-associative** cache has N ways per set. When a set is full, one line is **evicted** (thrown out), usually the least recently used one (**LRU**).',
    ],
    terms: [
      { term: 'Hit / miss', meaning: 'The line is / is not in the cache.' },
      { term: 'Compulsory / capacity / conflict miss', meaning: 'First touch / data does not fit / lines compete for one set.' },
      { term: 'Tag / index / offset', meaning: 'Address fields: which block, which set, which byte inside the line.' },
      { term: 'Set / way', meaning: 'A group of slots chosen by the index / one slot in a set.' },
      { term: 'Direct-mapped / N-way set-associative', meaning: 'One slot per set / N slots per set.' },
      { term: 'Eviction / LRU', meaning: 'Throwing a line out to make room / replacing the least recently used line.' },
    ],
    lab: { id: 'm2-cache', props: { lineSize: 16, sets: 8, ways: 1, preset: 'conflict' }, caption: 'Arrays a and b start exactly one cache-size apart, so a[i] and b[i] have the same index and fight over the same set: every access misses. Change ways to 2 (and sets to 4: same total size) and run it again. Then try "matrix column" with ways = 1 and ways = 2.' },
    program: {
      code: `#include <stdio.h>\n\n// Model: direct-mapped cache, 4 lines of 16 bytes (64 bytes in all).\nint valid[4], tag_of[4], hits, misses;\n\nvoid cache_access(int addr) {\n    int index = (addr / 16) % 4, tag = addr / 64;\n    if (valid[index] && tag_of[index] == tag) hits++;\n    else { misses++; valid[index] = 1; tag_of[index] = tag; }\n}\n\nint main(void) {\n    // an 8x8 grid of 4-byte numbers stored row by row: [r][c] is at byte 4*(8*r + c)\n    for (int r = 0; r < 8; r++)\n        for (int c = 0; c < 8; c++) cache_access(4 * (8 * r + c));\n    printf("row by row:       %d hits, %d misses\\n", hits, misses);\n    for (int i = 0; i < 4; i++) valid[i] = 0;\n    hits = misses = 0;\n    for (int c = 0; c < 8; c++)\n        for (int r = 0; r < 8; r++) cache_access(4 * (8 * r + c));\n    printf("column by column: %d hits, %d misses\\n", hits, misses);\n    return 0;\n}\n`,
      note: 'You do not need to read the C yet: run it and compare the two output lines. It models a tiny direct-mapped cache (4 lines of 16 bytes) and feeds it the addresses of an 8×8 grid of numbers stored row by row. Reading row by row uses all four numbers of each fetched line, so 3 of every 4 accesses hit. Reading column by column jumps 32 bytes each time, and every access evicts a line that is needed again later: no hits at all.',
    },
    internals: [
      'The lookup: take the index bits, go to that set, and compare the stored tag of each valid way with the address\'s tag. A match is a hit and the offset picks the byte. No match is a miss: the line is fetched, placed in a free way or in the way chosen by the replacement policy, and its tag is recorded.',
      'Example split: a cache with 64-byte lines and 64 sets uses 6 offset bits (bits 5–0) and 6 index bits (bits 11–6); all higher bits are the tag. Its size per way is 64 × 64 = 4 KiB. L1 data caches of this shape (with 8 or more ways) are common, but sizes and associativity differ between CPUs.',
      'Hardware **prefetchers** watch the access pattern and fetch lines before they are asked for. Walking memory in order, or with a constant step, is prefetched well; jumping around at random is not. Arranging data so that it is used in the order it is stored is one of the biggest speed-ups available to a programmer.',
    ],
    experiments: [
      'Example 1: Direct-mapped, 4 sets of 16-byte lines (64 bytes). Address 0 has index (0 ÷ 16) mod 4 = 0 and tag 0; address 64 has index (64 ÷ 16) mod 4 = 0 and tag 1. Same set, different tags: reading 0, 64, 0, 64 misses every time, each access evicting the other line (conflict misses).',
      'Example 2: The same two addresses in a 2-way cache with the same total size (2 sets × 2 ways × 16 bytes): both have index 0 and now fit side by side in its two ways. Reading 0, 64, 0, 64 gives 2 compulsory misses, then 2 hits.',
      'Example 3: A program walks through 1 MiB of data twice, and the cache holds 32 KiB. On the second pass the start of the data was evicted long ago: those are capacity misses. More ways would not help; the data simply does not fit.',
      'In the lab, run "matrix column" with ways = 1, then ways = 2. Which misses disappear, and what kind were they?',
    ],
    debug: {
      brief: 'A loop reads a[i] and b[i] alternately. The cache is 64 bytes and the arrays are tiny, yet every access misses. You do not need to read the C yet: run it, then compute the index of a[0] (address 0) and b[0] (address 64) by hand.',
      code: `#include <stdio.h>\n\n// Same tiny direct-mapped cache model: 4 lines x 16 bytes = 64 bytes.\nint valid[4], tag_of[4], hits = 0, misses = 0;\n\nvoid cache_access(int addr) {\n    int index = (addr / 16) % 4, tag = addr / 64;\n    if (valid[index] && tag_of[index] == tag) hits++;\n    else { misses++; valid[index] = 1; tag_of[index] = tag; }\n}\n\nint main(void) {\n    int a = 0;      // array a starts at byte 0\n    int b = 64;     // BUG: array b starts exactly one cache-size later\n    for (int i = 0; i < 16; i++) {      // read a[i] and b[i], 4-byte numbers\n        cache_access(a + 4 * i);\n        cache_access(b + 4 * i);\n    }\n    printf("%d hits, %d misses\\n", hits, misses);\n    return 0;\n}\n`,
      hint: 'index = (address ÷ 16) mod 4. Do a[0] and b[0] land in the same set? Do they have the same tag?',
      rootCause: 'b starts exactly 64 bytes (the cache size) after a, so a[i] and b[i] always have the same index but different tags. In a direct-mapped cache each access evicts the line the other one needs: conflict misses, even though the data would fit.',
      fix: 'Start b one line later (at 80) so its lines use different sets, or use a cache with 2 or more ways. Real software meets this with sizes and steps that are powers of two; padding by one cache line is the usual cure.',
    },
    quiz: [
      { q: 'A cache has 64-byte lines and 64 sets. How many address bits are the offset and the index?', options: ['6 offset, 6 index', '64 offset, 64 index', '8 offset, 6 index', '6 offset, 12 index'], answer: 0, explain: '2⁶ = 64 bytes per line and 2⁶ = 64 sets.' },
      { q: 'Two addresses have the same index and different tags, and the cache is 2-way set-associative. Can both be cached at once?', options: ['Yes, one in each way', 'No, they always conflict', 'Only if their offsets match', 'Only in L3'], answer: 0, explain: 'Associativity exists to let several lines share a set.' },
      { q: 'The very first access to a line misses. What kind of miss is it?', options: ['Compulsory', 'Conflict', 'Capacity', 'It is a hit'], answer: 0, explain: 'Nothing can be cached before it is touched once (unless a prefetcher guessed it).' },
      { q: 'A grid of numbers is stored row by row. Which reading order makes better use of each fetched line?', options: ['Row by row', 'Column by column', 'Both are the same', 'Neither uses the cache'], answer: 0, explain: 'Neighbours in a row are neighbours in memory, so one fetched line serves several reads. The program shows 48 hits against 0.' },
    ],
    practical: { task: 'A cache has 64 sets. How many address bits form the index? (number)', accept: ['6', 'six'], hint: '2 to the power of what is 64?', explain: '2⁶ = 64, so 6 index bits choose one of the 64 sets.' },
    revisitedIn: ['m2-multicore'],
  }),
];
