import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-slab split into 3 one-idea lessons: page allocation (buddy), slab cache, SLUB.
// Kernel code cannot run here, so every program is a user-space MODEL that runs in the simulator.
// Kernel names and messages were checked against Linux 6.6 (include/linux/gfp.h, include/linux/mmzone.h,
// mm/internal.h, include/linux/slab.h, include/linux/slub_def.h, mm/slab_common.c, mm/slub.c);
// the removals of SLOB and SLAB against v6.3/v6.4 and v6.7/v6.8.
export const parts: Lesson[] = [
  L({
    id: 'm12-slab.1', title: 'Page allocation',
    summary: 'The page allocator hands out blocks of 2^order contiguous pages. It splits larger blocks into buddies and merges free buddies back.',
    prerequisites: ['m12-kmalloc', 'm3-struct'],
    intro: [
      "Under kmalloc sits the **page allocator**. It manages all physical memory in **pages** of 4096 bytes on x86-64 (`getconf PAGESIZE` prints 4096). **It hands out blocks of 2^order contiguous pages**: order 0 is one page, order 1 two pages, order 2 four, up to order 10 (1024 pages, 4 MiB) by default. Kernel code calls it directly with `alloc_pages(gfp, order)` or `__get_free_pages(gfp, order)`. It frees with `__free_pages(page, order)` or `free_pages(addr, order)`, passing the same order back.",
      "It uses the **buddy** method. Think of a bar of chocolate you can only snap in halves. Free blocks are kept in one list per order. An order-n request takes a free block of order n. If there is none, the allocator takes a bigger block and splits it in halves, again and again. It keeps one half and puts the other half, its **buddy**, on the free list of the order below. That is **split / merge** in action: when a block is freed and its buddy is free too, the two merge back into one block of the next order, and the merging repeats upward.",
      "Finding a block's buddy needs no search. For a block of order n starting at page number p, the buddy starts at `p ^ (1 << n)`: flip one bit of the page number. The kernel uses the same expression (`__find_buddy_pfn` in mm/internal.h).",
      "Over time free memory ends up scattered in small blocks. Then plenty of memory is free, yet no large contiguous block exists. That is **fragmentation**.",
    ],
    terms: [
      { term: 'Page', meaning: 'The unit of memory management: 4096 bytes on x86-64 by default.' },
      { term: 'Order', meaning: 'Size of a page-allocator block as a power of two: order n = 2^n pages.' },
      { term: 'Page allocator', meaning: 'The lowest kernel allocator: it hands out blocks of physical pages (alloc_pages).' },
      { term: 'Buddy', meaning: 'The other half of the block a block was split from. Buddies merge when both are free.' },
      { term: 'Split / merge', meaning: 'Halving a free block to serve a smaller request; joining two free buddies into one larger block.' },
      { term: 'Fragmentation', meaning: 'Free memory scattered in small blocks, so no large contiguous block is available.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: a buddy allocator over 16 pages, orders 0..4.\n// is_free[o][p] = 1 when the order-o block starting at page p is free.\n#define MAXO 4\nint is_free[MAXO + 1][16];\n\nint alloc_pages(int order) {\n    for (int o = order; o <= MAXO; o++)\n        for (int p = 0; p < 16; p += 1 << o)\n            if (is_free[o][p]) {\n                is_free[o][p] = 0;\n                while (o > order) {               // split: keep the low half,\n                    o--;                          // the high half (the buddy) stays free\n                    is_free[o][p + (1 << o)] = 1;\n                    printf(\"  split: order-%d buddy at page %d is free\\n\", o, p + (1 << o));\n                }\n                return p;\n            }\n    return -1;\n}\n\nvoid free_pages(int p, int order) {\n    while (order < MAXO && is_free[order][p ^ (1 << order)]) {   // buddy free too?\n        is_free[order][p ^ (1 << order)] = 0;                    // merge the pair\n        p &= ~(1 << order);\n        order++;\n    }\n    is_free[order][p] = 1;\n    printf(\"freed: now one free order-%d block at page %d\\n\", order, p);\n}\n\nint main(void) {\n    is_free[MAXO][0] = 1;                 // start: one free block of 16 pages\n    int a = alloc_pages(0);\n    printf(\"order 0 -> page %d\\n\", a);\n    int b = alloc_pages(1);\n    printf(\"order 1 -> page %d\\n\", b);\n    free_pages(a, 0);\n    free_pages(b, 1);\n    return 0;\n}\n", note: 'A user-space MODEL of the buddy method over 16 pages, orders 0 to 4. Watch the first allocation split the 16-page block four times, leaving buddies of order 3, 2, 1 and 0. The second allocation finds the free order-1 block at page 2. Freeing page 0 merges it only with page 1 (pages 2-3 are in use); freeing pages 2-3 then merges all the way back to one order-4 block.' },
    internals: [
      "**Zones.** The kernel keeps one buddy system per zone (DMA, DMA32 and Normal on x86-64) and NUMA node. Order-0 requests are served from per-CPU lists without touching the shared free lists.",
      "**Costly orders.** For a request above order 3 (`PAGE_ALLOC_COSTLY_ORDER`), the kernel tries less hard to reclaim. It may run **compaction**, moving pages around to build contiguous free space.",
      "**Observe.** `/proc/buddyinfo` (readable by every user) shows how many free blocks of each order there are, per memory **zone**. On this course machine (machine-specific; it changes all the time) it showed `Node 0, zone Normal 37782 32819 17314 30745 22983 13011 5527 793 0 0 0`: 37,782 free single pages, 32,819 free pairs, …, 793 free order-7 blocks, and no free blocks of order 8, 9 or 10. Plenty of memory is free, but not in large pieces: that is fragmentation.",
      "**Limits.** Details (optional): in Linux 6.6 the largest order is `MAX_ORDER` (10 unless the architecture overrides it). It is inclusive, so `/proc/buddyinfo` has 11 columns. Linux 6.8 renamed the constant to `MAX_PAGE_ORDER`.",
    ],
    experiments: [
      'Example 1: `alloc_pages(GFP_KERNEL, 2)` returns 4 contiguous pages (16 KiB). If only an order-4 block is free, it is split into two order-3 blocks, and one of those into two order-2 blocks. One order-2 block is returned; one order-3 and one order-2 block go on the free lists.',
      'Example 2: the buddy of the order-1 block at page 6 is at `6 ^ 2` = page 4. The buddy of the order-2 block at page 4 is at `4 ^ 4` = page 0. Merging moves to the lower start: `p & ~(1 << n)`.',
      'Example 3: in the program, swap the two release calls (free b first, then a). Freeing b finds its buddy (pages 0-1) still partly in use, so it stays an order-1 block. Freeing a then merges 0 with 1, that pair with 2-3, and so on. The end result is the same order-4 block.',
    ],
    debug: {
      brief: 'A MODEL: the buddy state after allocating page 0 (order 0) and pages 2-3 (order 1). The code frees both, but the second free passes the wrong order. Run it: the memory never merges back into one 16-page block.',
      code: "#include <stdio.h>\n\n// MODEL: the buddy allocator from the lesson, 16 pages, orders 0..4.\n#define MAXO 4\nint is_free[MAXO + 1][16];\n\nvoid free_pages(int p, int order) {\n    while (order < MAXO && is_free[order][p ^ (1 << order)]) {\n        is_free[order][p ^ (1 << order)] = 0;\n        p &= ~(1 << order);\n        order++;\n    }\n    is_free[order][p] = 1;\n    printf(\"freed: free order-%d block at page %d\\n\", order, p);\n}\n\nint main(void) {\n    // state after alloc order 0 (page 0) and alloc order 1 (pages 2-3):\n    is_free[0][1] = 1; is_free[2][4] = 1; is_free[3][8] = 1;\n    free_pages(0, 0);\n    free_pages(2, 0);            // BUG: the block at page 2 was order 1\n    return 0;\n}\n",
      hint: 'Compare the order used to allocate pages 2-3 with the order passed to free_pages.',
      rootCause: 'The block at page 2 was allocated with order 1, but freed with order 0. The allocator trusts the order it is given: it returns only page 2, its order-0 buddy (page 3) is still marked in use, so nothing merges and page 3 is lost for good. The kernel likewise trusts the order passed to __free_pages/free_pages; a wrong order leaks pages or, if too large, frees pages someone else still uses.',
      fix: 'Free with the same order used to allocate: free_pages(2, 1). In the kernel, keep the order next to the pointer (or use get_order(size) in both places).',
    },
    quiz: [
      { q: 'In /proc/buddyinfo a zone shows 8 free blocks in the order-9 column. How big is each block on x86-64?', options: ['512 pages = 2 MiB', '9 pages', '9 KiB', '4 MiB'], answer: 0, explain: 'Order 9 means 2^9 = 512 pages of 4 KiB: 2 MiB each.' },
      { q: 'The only free block is order 3 (8 pages). An order-1 request arrives. What is left on the free lists afterwards?', options: ['One order-2 block and one order-1 block', 'One order-2 block only', 'Three order-1 blocks', 'Nothing: the whole block is used'], answer: 0, explain: 'Order 3 splits into two order-2 blocks (one goes free); the other splits into two order-1 blocks (one is returned, one goes free).' },
      { q: 'What is the buddy of the order-2 block that starts at page 12?', options: ['Page 8', 'Page 16', 'Page 14', 'Page 10'], answer: 0, explain: '12 ^ (1 << 2) = 12 ^ 4 = 8.' },
      { q: 'Why can a large kmalloc fail on a machine with gigabytes of free memory?', options: ['No free block of the needed order exists: the free memory is fragmented into small blocks', 'kmalloc only uses the DMA zone', 'The page allocator is limited to 4 MiB in total', 'Free memory cannot be used by drivers'], answer: 0, explain: 'A large kmalloc needs one physically contiguous high-order block, and buddyinfo often shows none above some order.' },
    ],
    practical: { task: 'How many pages does an order-3 block contain?', accept: ['8', 'eight', '8 pages'], hint: 'Order n is 2^n pages.', explain: '2^3 = 8 pages, 32 KiB on x86-64.' },
  }),

  L({
    id: 'm12-slab.2', title: 'Slab cache',
    summary: 'A slab cache takes pages from the page allocator and cuts them into equal objects of one size. Small allocations then need no page-sized blocks.',
    prerequisites: ['m12-slab.1'],
    intro: [
      "Most kernel objects are far smaller than a page: a 40-byte list entry, a few-hundred-byte file structure. A whole page for each would waste most of it. The **slab allocator** takes pages from the page allocator and cuts them into equal-sized **objects**, like a tray of ice-cube moulds. A **slab** is one block of pages cut that way. A **cache (kmem_cache)** (`struct kmem_cache`) is the set of slabs for one object size or type, with its own name.",
      "Allocating from a cache means taking a free object from one of its slabs. **Only when every slab is full does the cache ask the page allocator for a new slab.** A slab is **full** (no free object), partial (some free), or **empty** (all free; such a slab can be given back to the page allocator). A **partial slab** is where the next allocation comes from.",
      "The kmalloc-N caches from m12-kmalloc are slab caches of this kind. Code that allocates many objects of one struct can create its own cache with **kmem_cache_create**: `cache = kmem_cache_create(\"my_session\", sizeof(struct session), 0, 0, NULL);`. Then it uses `kmem_cache_alloc(cache, GFP_KERNEL)` and `kmem_cache_free(cache, obj)`, and `kmem_cache_destroy(cache)` when the module unloads. The objects fit exactly (no rounding up to a size class), and the cache appears by name in the kernel's statistics.",
    ],
    terms: [
      { term: 'Slab', meaning: 'One or more contiguous pages cut into equal-sized objects.' },
      { term: 'Cache (kmem_cache)', meaning: 'All the slabs for one object size or type, with its own name and statistics.' },
      { term: 'Object', meaning: 'One fixed-size piece of a slab, handed out by one allocation.' },
      { term: 'Partial slab', meaning: 'A slab with some objects in use and some free.' },
      { term: 'kmem_cache_create', meaning: 'Creates a named cache for objects of one size: (name, size, align, flags, constructor).' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: a slab cache for one object size. Each slab is one 4096-byte page\n// cut into equal objects; a new slab is taken only when all slabs are full.\n#define PAGE_SIZE 4096\n\nstruct cache { const char *name; int size, per_slab, slabs, inuse; };\n\nvoid cache_alloc(struct cache *c) {\n    if (c->inuse == c->slabs * c->per_slab) {\n        c->slabs++;\n        printf(\"%s: no free object, new slab %d from the page allocator\\n\", c->name, c->slabs);\n    }\n    c->inuse++;\n}\n\nint main(void) {\n    struct cache c = {\"my_session\", 700, 0, 0, 0};\n    c.per_slab = PAGE_SIZE / c.size;\n    printf(\"%s: %d objects of %d bytes per slab, %d bytes left over\\n\",\n           c.name, c.per_slab, c.size, PAGE_SIZE - c.per_slab * c.size);\n    for (int i = 0; i < 12; i++)\n        cache_alloc(&c);\n    printf(\"%d objects in use in %d slabs\\n\", c.inuse, c.slabs);\n    return 0;\n}\n", note: 'A user-space MODEL of a cache for 700-byte objects with one 4096-byte page per slab: 5 objects fit, 596 bytes are left over. Watch when "new slab" is printed: on the 1st, 6th and 11th allocation, each time all existing slabs are full.' },
    internals: [
      "**Create.** In Linux 6.6 the prototype is `struct kmem_cache *kmem_cache_create(const char *name, unsigned int size, unsigned int align, slab_flags_t flags, void (*ctor)(void *));`. The optional constructor runs when a new slab is filled with objects, not on every allocation. kmem_cache_create returns NULL on failure.",
      "**Size the slab.** Real slabs are not always one page. The allocator picks an order for each cache so that the leftover space is small and enough objects fit. It uses up to order 3 (`slub_max_order` defaults to `PAGE_ALLOC_COSTLY_ORDER`).",
      "**Merge.** Caches with compatible size, alignment and flags are **merged** by default, so a module's cache may be an alias of an existing one. Booting with `slab_nomerge` keeps them apart.",
      "**Observe.** `/sys/kernel/slab` lists every cache by name (586 entries on this course machine, including task_struct, dentry, inode_cache and the kmalloc-N caches). The detailed statistics are root-only: as a normal user, reading `/proc/slabinfo` and the per-cache files such as `/sys/kernel/slab/kmalloc-64/order` printed `Permission denied` here. `/proc/meminfo` shows the totals in its `Slab`, `SReclaimable` and `SUnreclaim` lines.",
    ],
    experiments: [
      'Example 1: a cache of 512-byte objects in one-page slabs holds 4096 / 512 = 8 objects per slab, with nothing left over. The 9th allocation needs a second slab.',
      'Example 2: in the program, set the size to 1000. 4 objects fit per slab, 96 bytes are left over, and 12 allocations need 3 slabs.',
      'Example 3: `kmalloc(sizeof(struct session), GFP_KERNEL)` with a 200-byte struct uses kmalloc-256 and wastes 56 bytes per object. A dedicated cache created with size 200 stores exactly 200-byte objects (plus any alignment), 20 per 4096-byte page.',
    ],
    debug: {
      brief: 'A MODEL of a module that creates a cache, allocates three session objects, frees two of them when sessions close, and destroys the cache in its exit function. Run it and explain the warning.',
      code: "#include <stdio.h>\n\n// MODEL: a module creates a cache at load time and destroys it at unload.\nstruct cache { const char *name; int inuse; };\n\nvoid cache_destroy(struct cache *c) {\n    if (c->inuse)\n        printf(\"WARNING: kmem_cache_destroy %s: Slab cache still has objects\\n\", c->name);\n    else\n        printf(\"%s destroyed\\n\", c->name);\n}\n\nint main(void) {\n    struct cache c = {\"my_session\", 0};\n    for (int i = 0; i < 3; i++)\n        c.inuse++;                // kmem_cache_alloc() for three sessions\n    for (int i = 0; i < 2; i++)\n        c.inuse--;                // kmem_cache_free() on close: two of them\n    cache_destroy(&c);            // module_exit\n    return 0;\n}\n",
      hint: 'How many objects are still allocated when cache_destroy runs?',
      rootCause: 'One session object is never freed, so the cache still has an object in use when it is destroyed. In Linux 6.6 kmem_cache_destroy warns "kmem_cache_destroy <name>: Slab cache still has objects when called from <caller>"; the leaked object is lost, and any pointer to it is left pointing at memory the cache no longer manages.',
      fix: 'Free every object (here: the third session) before kmem_cache_destroy, for example by walking the module\'s list of open sessions in its exit function.',
    },
    quiz: [
      { q: 'What does a slab cache do when all its slabs are full and an allocation arrives?', options: ['Takes a new slab from the page allocator', 'Returns NULL at once', 'Moves objects to free space', 'Uses vmalloc'], answer: 0, explain: 'A full cache grows by one slab, which the page allocator provides.' },
      { q: 'How many 1024-byte objects fit in a one-page (4096-byte) slab?', options: ['4', '8', '3', '1'], answer: 0, explain: '4096 / 1024 = 4.' },
      { q: 'Which call returns an object to the cache it came from?', options: ['kmem_cache_free(cache, obj)', 'kfree_cache(obj)', 'kmem_cache_destroy(obj)', 'free_pages(obj, 0)'], answer: 0, explain: 'kmem_cache_free takes the cache and the object. kmem_cache_destroy removes the whole cache.' },
      { q: 'Why give a frequently allocated struct its own kmem_cache instead of using kmalloc?', options: ['Objects fit exactly, and the cache has its own name and statistics', 'kmalloc cannot allocate structs', 'Dedicated caches never run out of memory', 'kmalloc only works in process context'], answer: 0, explain: 'No rounding up to a size class, and the cache shows up by name, which helps accounting and debugging.' },
    ],
    practical: { task: 'In the program, change the object size to 512. How many objects fit in each slab?', accept: ['8'], hint: 'per_slab = PAGE_SIZE / size.', explain: '4096 / 512 = 8, with 0 bytes left over.' },
  }),

  L({
    id: 'm12-slab.3', title: 'SLUB',
    summary: 'SLUB, the only slab allocator in Linux 6.8 and later, keeps the free list inside the free objects. It serves most allocations from a per-CPU slab.',
    prerequisites: ['m12-slab.2'],
    intro: [
      "**SLUB** is the slab allocator in today's kernels. SLOB was removed in Linux 6.4 and the older SLAB in 6.8, so since 6.8 SLUB is the only one. Its main trick is where it keeps the list of free objects, the **freelist**: **inside the free objects themselves**. A free object's memory is unused anyway, so SLUB writes the address of the next free object into it. That stored address is the **free pointer**. The slab needs no separate table.",
      "Allocating pops the first object off the freelist: read the free pointer stored in it, make that the new head, hand out the object. Freeing pushes the object back: write the current head into it and make it the head. Both take a few instructions and no search. The last object freed is the first handed out (**LIFO**), so its memory is likely still in the CPU cache.",
      "To avoid sharing a lock between CPUs, SLUB gives each CPU its own current slab and freelist for every cache: the **per-CPU slab**. Most allocations and frees touch only that per-CPU state. When the current slab runs out, SLUB takes a **partial** slab from its lists. Only if there is none does it ask the page allocator for a new slab.",
      "Fast reuse has a dark side: a stale pointer to a freed object soon points at someone else's object. **Poisoning** fills freed objects with a known byte so such use can be detected.",
    ],
    terms: [
      { term: 'SLUB', meaning: 'The slab allocator implementation in current Linux kernels.' },
      { term: 'Freelist', meaning: 'The list of free objects in a slab. SLUB stores each next pointer inside the free object.' },
      { term: 'Free pointer', meaning: 'The next-free-object pointer stored inside a free object.' },
      { term: 'LIFO', meaning: 'Last in, first out: the most recently freed object is the next one handed out.' },
      { term: 'Per-CPU slab', meaning: 'The slab each CPU currently allocates from, without locking against other CPUs.' },
      { term: 'Poisoning', meaning: 'Filling freed objects with a known byte (0x6b in SLUB) so later use of freed memory is detectable.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL of a SLUB slab: one 64-byte \"page\" cut into 4 objects of 16 bytes.\n// A FREE object stores the number of the next free object inside itself,\n// at byte 8 (SLUB keeps the free pointer near the middle of the object).\n#define OBJ 16\n#define NOBJ 4\n#define FP 8                          // where the free pointer lives\nunsigned char page[NOBJ * OBJ];\nint freelist;                         // first free object, -1 = none\n\nint slab_alloc(void) {\n    int obj = freelist;\n    if (obj >= 0)\n        freelist = (signed char)page[obj * OBJ + FP];   // pop: read the next pointer\n    return obj;\n}\n\nvoid slab_free(int obj) {\n    page[obj * OBJ + FP] = (unsigned char)freelist;      // push: write the next pointer\n    freelist = obj;\n}\n\nint main(void) {\n    freelist = -1;\n    for (int i = NOBJ - 1; i >= 0; i--)          // build the list 0 -> 1 -> 2 -> 3\n        slab_free(i);\n    int a = slab_alloc(), b = slab_alloc(), c = slab_alloc();\n    printf(\"a=%d b=%d c=%d, freelist=%d\\n\", a, b, c, freelist);\n    slab_free(b);\n    printf(\"free b: freelist=%d, next stored in b = %d\\n\", freelist, (signed char)page[b * OBJ + FP]);\n    printf(\"next alloc -> %d (b's memory again)\\n\", slab_alloc());\n    return 0;\n}\n", note: 'A user-space MODEL of one SLUB slab: a 64-byte page cut into 4 objects of 16 bytes. Object numbers stand in for pointers, and each free object stores the next one at byte 8. Watch b: after slab_free(b), byte 8 of b holds 3 (the old head), and the next allocation returns b again.' },
    internals: [
      "**Fast path.** In Linux 6.6 each cache has a `struct kmem_cache_cpu` per CPU with `freelist`, `tid` (a transaction id), `slab` (the current slab) and, with CONFIG_SLUB_CPU_PARTIAL, `partial` (a few partial slabs kept for this CPU). The fast path updates freelist and tid together with one cmpxchg instruction, so it needs no lock. Each NUMA node also keeps a list of partial slabs, shared by its CPUs.",
      "**Free pointer.** SLUB stores it near the middle of the object (`s->offset = ALIGN_DOWN(s->object_size / 2, sizeof(void *))` in mm/slub.c, 6.6), so a small overflow from a neighbouring object does not hit it. For caches with a constructor, RCU freeing or poisoning, it is placed after the object instead, so the object's contents survive.",
      "**Hardening.** With CONFIG_SLAB_FREELIST_HARDENED (set in this course machine's kernel config) the stored value is XOR-ed with a per-cache random value and the byte-swapped address it is stored at. A write into a freed object cannot simply plant a pointer.",
      "**Debug.** LIFO reuse means a stale pointer to a freed object quickly points at someone else's new object. That is why use-after-free bugs in the kernel are both common and dangerous. Booting with `slub_debug` fills freed objects with 0x6b (POISON_FREE), adds red zones around objects, and checks them on the next allocation. KASAN reports the bad access directly.",
    ],
    experiments: [
      'Example 1: with the freelist 0 -> 1 -> 2 -> 3, three allocations return 0, 1 and 2 and leave the head at 3, exactly as the program prints. No object was searched for: each allocation read one stored number.',
      'Example 2: free b (1), then c (2). c is pushed last, so the head is 2, c stores 1, and b stores 3. The next two allocations return 2 and then 1, in reverse order of freeing.',
      'Example 3: in the program, the last free object stores -1 ("no next object"), the model\'s NULL. After a, b, c and the reallocated b, allocating d gets 3. One more allocation returns -1: the slab is full, and real SLUB would move to another slab.',
    ],
    debug: {
      brief: 'A MODEL of a use-after-free in a slab cache. A session object is freed but the code keeps its pointer. Another part of the kernel immediately allocates an object of the same size and writes "user=root role=admin". Run it: what does the stale pointer show?',
      code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL: a use-after-free in a slab cache. Freed objects are handed out again\n// at once, so a stale pointer silently reads (or corrupts) someone else's object.\n#define OBJ 32\n#define NOBJ 4\nchar slab[NOBJ][OBJ];\nint used[NOBJ];\n\nchar *cache_alloc(void) {\n    for (int i = NOBJ - 1; i >= 0; i--)            // most recently freed slot first (LIFO-like)\n        if (!used[i]) { used[i] = 1; return slab[i]; }\n    return NULL;\n}\nvoid cache_free(char *p) { used[(p - &slab[0][0]) / OBJ] = 0; }\n\nint main(void) {\n    char *session = cache_alloc();\n    strcpy(session, \"user=alice role=user\");\n    printf(\"session object: %s\\n\", session);\n\n    cache_free(session);                           // freed ...\n    char *other = cache_alloc();                   // ... and immediately reused\n    strcpy(other, \"user=root role=admin\");\n\n    printf(\"same memory? %s\\n\", other == session ? \"yes\" : \"no\");\n    printf(\"stale pointer now reads: %s\\n\", session);   // BUG: use after free\n    return 0;\n}\n",
      hint: 'Which slot does cache_alloc hand out right after cache_free(session)?',
      rootCause: 'The allocator reuses the most recently freed slot first, so other gets exactly the memory session points to. Reading through session now reads the new object; writing through it would corrupt it. In the real kernel this is a classic privilege-escalation pattern.',
      fix: 'After freeing, clear every pointer to the object (session = NULL) and make sure no other path still holds one; use reference counting (refcount_t, kref) when several users share an object. Test with slub_debug or KASAN, which catch the access.',
    },
    quiz: [
      { q: 'Where does SLUB keep the pointer to the next free object?', options: ['Inside the free object itself', 'In a separate bitmap after the slab', 'In the page table', 'In the kmalloc-8 cache'], answer: 0, explain: 'A free object\'s memory is unused, so SLUB stores the free pointer in it (near the middle in 6.6, or just after the object for some caches).' },
      { q: 'You free object X and immediately allocate from the same cache on the same CPU. What do you most likely get?', options: ['X\'s memory again', 'A brand-new page', 'NULL', 'An object from a different cache'], answer: 0, explain: 'The per-CPU freelist is last-in first-out, so the just-freed object is handed out next.' },
      { q: 'What does SLUB do when the current per-CPU slab has no free objects?', options: ['Takes a partial slab, and only if there is none a new slab from the page allocator', 'Returns NULL', 'Waits for another CPU to free an object', 'Switches to the SLAB allocator'], answer: 0, explain: 'Partial slabs are used first, so memory already taken from the page allocator is filled before more is requested.' },
      { q: 'With slub_debug enabled, what byte fills a freed object?', options: ['0x6b', '0x00', '0xff', '0x5a'], answer: 0, explain: '0x6b is POISON_FREE. 0x5a (POISON_INUSE) is used for padding.' },
    ],
    practical: { task: 'Which slab allocator is the only one left in Linux 6.8 and later?', accept: ['slub'], hint: 'SLOB went in 6.4, SLAB in 6.8.', explain: 'SLUB.' },
  }),
];
