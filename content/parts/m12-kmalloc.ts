import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 12, status: 'ready' });

// m12-kmalloc split into 5 one-idea lessons: allocation context, kmalloc, kzalloc, vmalloc, matching release.
// Kernel code cannot run here, so every program is a user-space MODEL that runs in the simulator.
// Kernel names, flag definitions and messages were checked against Linux 6.6 (include/linux/gfp_types.h,
// include/linux/slab.h, mm/slab_common.c, mm/util.c, mm/vmalloc.c, kernel/sched/core.c, include/linux/sched/mm.h);
// GFP_NOWAIT also against 6.12.
export const parts: Lesson[] = [
  L({
    id: 'm12-kmalloc.1', title: 'Allocation context',
    summary: 'Whether kernel code may sleep decides which GFP flags it passes to the allocator. GFP_KERNEL in process context; GFP_ATOMIC or GFP_NOWAIT in atomic context.',
    prerequisites: ['m12-init-printk', 'm1-bitmask'],
    intro: [
      "Kernel code always runs in some context, and the context decides whether it may **sleep**: stop and let the scheduler run something else until it can continue. Code running for a process (a system call, a module's init function, a driver's probe) is in **process context** and may sleep. Code in an interrupt handler, a timer callback, or holding a spinlock is in **atomic context**. It must finish without sleeping: nothing could wake it up correctly, or another CPU is spinning, waiting for the lock.",
      "Every kernel allocation takes a set of **GFP flags** (\"get free pages\"). They say what the allocator may do when free memory is short. The big question is whether it may sleep while it does a **reclaim**: writing out dirty pages, shrinking caches. **GFP_KERNEL** allows that, so it is the normal choice in process context. **GFP_ATOMIC** never sleeps and may use a small emergency reserve. **GFP_NOWAIT** never sleeps and does not touch the reserve. Both fail more easily than GFP_KERNEL.",
      "The flags are bits, combined with `|` like any bit mask. In Linux 6.6 `include/linux/gfp_types.h` defines `GFP_KERNEL (__GFP_RECLAIM | __GFP_IO | __GFP_FS)`, `GFP_ATOMIC (__GFP_HIGH|__GFP_KSWAPD_RECLAIM)` and `GFP_NOWAIT (__GFP_KSWAPD_RECLAIM)`. **Only the __GFP_DIRECT_RECLAIM bit (part of __GFP_RECLAIM) lets the caller itself sleep.**",
    ],
    terms: [
      { term: 'Sleep', meaning: 'Stop running and let the scheduler run other tasks until a condition is met.' },
      { term: 'Process context', meaning: 'Kernel code running on behalf of a process (system call, module init, probe). It may sleep.' },
      { term: 'Atomic context', meaning: 'Interrupt handlers, timers, softirqs, and code holding a spinlock or with preemption disabled. It must not sleep.' },
      { term: 'GFP flags', meaning: 'Bits passed to kernel allocators saying what they may do: sleep, start I/O, use reserves, zero the memory.' },
      { term: 'Reclaim', meaning: 'Freeing memory by writing out dirty pages, dropping caches or swapping. It can take a long time.' },
      { term: 'GFP_KERNEL', meaning: 'The normal flags in process context: the allocator may sleep to reclaim memory.' },
      { term: 'GFP_ATOMIC', meaning: 'Flags for atomic context: never sleep, may use emergency reserves.' },
      { term: 'GFP_NOWAIT', meaning: 'Never sleep and do not use the reserves; fails rather than wait.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: GFP bits (this model's own values; the combinations follow\n// include/linux/gfp_types.h of Linux 6.6)\n#define DIRECT_RECLAIM 1   // the caller may sleep while memory is freed up\n#define KSWAPD_RECLAIM 2   // may wake the kswapd background thread\n#define IO             4   // may start disk I/O\n#define FS             8   // may call into filesystems\n#define HIGH          16   // may use emergency reserves\n\nconst int GFP_KERNEL = DIRECT_RECLAIM | KSWAPD_RECLAIM | IO | FS;\nconst int GFP_ATOMIC = HIGH | KSWAPD_RECLAIM;\nconst int GFP_NOWAIT = KSWAPD_RECLAIM;\n\nint atomic_ctx = 0;        // 1 = interrupt handler, or a spinlock is held\n\nvoid alloc(const char *what, int flags) {\n    if ((flags & DIRECT_RECLAIM) && atomic_ctx)\n        printf(\"%-10s BUG: sleeping function called from invalid context\\n\", what);\n    else\n        printf(\"%-10s ok, %s\\n\", what, (flags & DIRECT_RECLAIM) ? \"may sleep\" : \"never sleeps\");\n}\n\nint main(void) {\n    alloc(\"GFP_KERNEL\", GFP_KERNEL);        // process context: fine\n    atomic_ctx = 1;                         // spin_lock(&lock);\n    alloc(\"GFP_ATOMIC\", GFP_ATOMIC);\n    alloc(\"GFP_NOWAIT\", GFP_NOWAIT);\n    alloc(\"GFP_KERNEL\", GFP_KERNEL);        // the bug\n    atomic_ctx = 0;                         // spin_unlock(&lock);\n    return 0;\n}\n", note: 'A user-space MODEL: the bit values are this program\'s own, but the three combinations follow Linux 6.6. atomic_ctx stands for "inside an interrupt handler or holding a spinlock". Watch the last call: GFP_KERNEL contains the DIRECT_RECLAIM bit, so in atomic context the model prints the start of the message a real kernel prints.' },
    internals: [
      "**Check.** Before allocating, kmalloc calls `might_alloc(flags)`, which does `might_sleep_if(gfpflags_allow_blocking(gfp_mask))`. If the flags allow sleeping, the kernel checks that sleeping is allowed here.",
      "**Report.** On kernels built with CONFIG_DEBUG_ATOMIC_SLEEP the check prints (kernel/sched/core.c, Linux 6.6) `BUG: sleeping function called from invalid context at <file>:<line>`, then `in_atomic(): …, irqs_disabled(): …` and a stack trace. Without that option (as on this course machine's 7.0 kernel) nothing is printed until the allocation really sleeps. That may happen only under memory pressure, so the bug can hide for months.",
      "**Refine.** The other bits shape what GFP_KERNEL may do. `__GFP_KSWAPD_RECLAIM` only wakes the background thread kswapd, which is safe in any context. `__GFP_IO` and `__GFP_FS` allow starting disk I/O and calling into filesystems; GFP_NOIO and GFP_NOFS drop them inside the block and filesystem layers to avoid recursion. `__GFP_HIGH` (in GFP_ATOMIC) lets the request dip into memory kept back for urgent allocations.",
      "**Later kernels.** Details (optional): in Linux 6.12 GFP_NOWAIT became `(__GFP_KSWAPD_RECLAIM | __GFP_NOWARN)`, so its failures no longer print an allocation-failure warning.",
    ],
    experiments: [
      'Example 1: a system call handler, such as a driver\'s `write()`, runs in process context. `kmalloc(64, GFP_KERNEL)` there may sleep while memory is reclaimed. That is fine: the calling process just waits a little longer.',
      'Example 2: between `spin_lock(&dev->lock)` and `spin_unlock(&dev->lock)` the code is in atomic context. An allocation there must use `GFP_ATOMIC` (or `GFP_NOWAIT`). Better still, move it before the lock is taken, so GFP_KERNEL can be used.',
      'Example 3: in the program, `GFP_KERNEL & DIRECT_RECLAIM` is 1, while `GFP_ATOMIC & DIRECT_RECLAIM` and `GFP_NOWAIT & DIRECT_RECLAIM` are 0. That one bit is what the might_sleep check looks at.',
    ],
    debug: {
      brief: 'A MODEL of a network driver: probe() allocates fine, but the interrupt handler\'s allocation triggers the kernel\'s sleeping-in-atomic-context report. Run it and find the wrong flag.',
      code: "#include <stdio.h>\n\n// MODEL: a network driver's interrupt handler allocates a buffer.\n#define DIRECT_RECLAIM 1\n#define KSWAPD_RECLAIM 2\nconst int GFP_KERNEL = DIRECT_RECLAIM | KSWAPD_RECLAIM | 4 | 8;\nint atomic_ctx = 0;\n\nvoid kmalloc_model(int size, int flags) {\n    if ((flags & DIRECT_RECLAIM) && atomic_ctx)\n        printf(\"BUG: sleeping function called from invalid context\\n\");\n    else\n        printf(\"allocated %d bytes\\n\", size);\n}\n\nvoid irq_handler(void) {\n    atomic_ctx = 1;                     // interrupts run in atomic context\n    kmalloc_model(256, GFP_KERNEL);     // a packet buffer\n    atomic_ctx = 0;\n}\n\nint main(void) {\n    kmalloc_model(64, GFP_KERNEL);      // from probe(): process context\n    irq_handler();\n    return 0;\n}\n",
      hint: 'Which context does irq_handler run in, and which flags does it pass?',
      rootCause: 'An interrupt handler runs in atomic context, but it passes GFP_KERNEL, which includes __GFP_DIRECT_RECLAIM and so may sleep. A real kernel with CONFIG_DEBUG_ATOMIC_SLEEP prints "BUG: sleeping function called from invalid context"; without it the handler may actually sleep under memory pressure and hang or crash the system.',
      fix: 'Use kmalloc(256, GFP_ATOMIC) in the handler and handle a NULL result (drop the packet), or allocate the buffers in advance in process context.',
    },
    quiz: [
      { q: 'A timer callback needs a 64-byte buffer. Which call is correct?', options: ['kmalloc(64, GFP_ATOMIC)', 'kmalloc(64, GFP_KERNEL)', 'kmalloc(64, GFP_NOIO)', 'kmalloc(64, GFP_NOFS)'], answer: 0, explain: 'Timer callbacks run in softirq context, where sleeping is forbidden. GFP_KERNEL, GFP_NOIO and GFP_NOFS all contain __GFP_DIRECT_RECLAIM and may sleep.' },
      { q: 'Which GFP bit lets the caller itself sleep while memory is reclaimed?', options: ['__GFP_DIRECT_RECLAIM', '__GFP_KSWAPD_RECLAIM', '__GFP_HIGH', '__GFP_ZERO'], answer: 0, explain: '__GFP_KSWAPD_RECLAIM only wakes the background thread kswapd; direct reclaim is done by the caller and may sleep.' },
      { q: 'Code in a module\'s init function, with no lock held, allocates a 200-byte struct. What is the usual flag?', options: ['GFP_KERNEL', 'GFP_ATOMIC', 'GFP_NOWAIT', 'No flags: init functions cannot allocate'], answer: 0, explain: 'Module init runs in process context, so it may sleep; GFP_KERNEL is the most reliable choice there. GFP_ATOMIC would needlessly use the reserves.' },
      { q: 'In Linux 6.6, what does GFP_ATOMIC consist of?', options: ['__GFP_HIGH | __GFP_KSWAPD_RECLAIM', '__GFP_RECLAIM | __GFP_IO | __GFP_FS', '__GFP_KSWAPD_RECLAIM only', '__GFP_DIRECT_RECLAIM | __GFP_HIGH'], answer: 0, explain: 'GFP_ATOMIC may use reserves (__GFP_HIGH) and wake kswapd, but has no direct reclaim, so it never sleeps. The second option is GFP_KERNEL and the third is GFP_NOWAIT in 6.6.' },
    ],
    practical: { task: 'Which GFP flag set should an interrupt handler pass to kmalloc when it may use the emergency reserves?', accept: ['gfp_atomic'], hint: 'It must never sleep.', explain: 'GFP_ATOMIC: it never sleeps and may use the reserves (__GFP_HIGH).' },
  }),

  L({
    id: 'm12-kmalloc.2', title: 'kmalloc',
    summary: 'kmalloc(size, flags) returns physically contiguous memory rounded up to a size class, or NULL. Always check the result.',
    prerequisites: ['m12-kmalloc.1'],
    intro: [
      "Kernel code cannot call malloc. Its everyday allocator is **kmalloc**(size, flags), declared in `<linux/slab.h>`. It returns a pointer to at least `size` bytes, or NULL if no memory could be found with the given flags. The memory is **physically contiguous**: consecutive addresses in RAM, not only in the virtual address space. Devices doing DMA often need that.",
      "kmalloc is fast because it never searches for a free area of exactly your size. It rounds the request up to a **size class** and takes a ready-made object from the cache of that size, like picking the next box size up off a shelf. On x86-64 with 4 KiB pages the classes are kmalloc-8, -16, -32, -64, -96, -128, -192, -256, -512, -1k, -2k, -4k and -8k (the list on this course machine in `/sys/kernel/slab`). A request above 8 KiB bypasses the caches and gets whole pages.",
      "**Every allocation can fail, so every result must be checked.** When kmalloc gives NULL, kernel code returns **-ENOMEM** (\"out of memory\") to its caller. For arrays, use **kmalloc_array**(n, size, flags): it returns NULL if `n * size` would overflow, instead of silently allocating too little.",
    ],
    terms: [
      { term: 'kmalloc', meaning: 'The kernel\'s general-purpose allocator for small and medium objects.' },
      { term: 'Physically contiguous', meaning: 'Occupying consecutive physical RAM addresses, not only consecutive virtual addresses.' },
      { term: 'Size class', meaning: 'One of the fixed object sizes kmalloc rounds a request up to.' },
      { term: '-ENOMEM', meaning: 'The negative error code kernel functions return when an allocation failed.' },
      { term: 'kmalloc_array', meaning: 'Allocate n elements of a given size, returning NULL if n × size overflows.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: kmalloc rounds a request up to a size class (the kmalloc-N caches\n// of x86-64 with 4 KiB pages); above 8192 bytes it asks the page allocator.\nint classes[13] = {8, 16, 32, 64, 96, 128, 192, 256, 512, 1024, 2048, 4096, 8192};\nconst char *names[13] = {\"8\", \"16\", \"32\", \"64\", \"96\", \"128\", \"192\", \"256\", \"512\", \"1k\", \"2k\", \"4k\", \"8k\"};\n\nint size_class(int n) {                      // index of the cache, or -1\n    for (int i = 0; i < 13; i++)\n        if (n <= classes[i])\n            return i;\n    return -1;                                // too big for the caches\n}\n\nint main(void) {\n    int sizes[6] = {1, 40, 100, 150, 3000, 10000};\n    for (int i = 0; i < 6; i++) {\n        int c = size_class(sizes[i]);\n        if (c >= 0)\n            printf(\"kmalloc(%5d) -> kmalloc-%s, %d bytes unused\\n\", sizes[i], names[c], classes[c] - sizes[i]);\n        else\n            printf(\"kmalloc(%5d) -> whole pages from the page allocator\\n\", sizes[i]);\n    }\n    return 0;\n}\n", note: 'A user-space MODEL of kmalloc\'s first step: pick the size class. The classes and cache names are the real ones on x86-64 with 4 KiB pages (mm/slab_common.c, Linux 6.6). Watch the unused bytes: 150 fits kmalloc-192 rather than 256, and 10000 is too big for any cache.' },
    internals: [
      "**Pick a cache.** In Linux 6.6 `include/linux/slab.h` sets `KMALLOC_SHIFT_HIGH (PAGE_SHIFT + 1)`, so the largest kmalloc cache holds 2^13 = 8192 bytes.",
      "**Or take pages.** For larger sizes `kmalloc()` calls `kmalloc_large()`, which takes a block of 2^order pages from the page allocator. Large physically contiguous blocks get scarce on a system that has run for a long time, so big kmalloc requests fail more often.",
      "**Edge cases.** `kmalloc(0, …)` returns the special value ZERO_SIZE_PTR (`((void *)16)` in 6.6), not NULL. It faults if dereferenced, and kfree accepts it. Writing past the size you asked for is a bug even when the object behind it is larger, and KASAN reports it.",
      "**Check and unwind.** The normal kernel pattern checks each allocation and undoes earlier ones on failure: `p = kmalloc(sizeof(*p), GFP_KERNEL); if (!p) return -ENOMEM;`. Writing `sizeof(*p)` instead of the type name keeps the size right if p's type changes.",
    ],
    experiments: [
      'Example 1: `kmalloc(100, GFP_KERNEL)` is served from kmalloc-128. 100 does not fit 96, so the next class up is used, and 28 bytes of the object are unused.',
      'Example 2: `kmalloc(5000, GFP_KERNEL)` comes from kmalloc-8k, the largest cache. `kmalloc(10000, GFP_KERNEL)` is above 8192, so it gets an order-2 block (4 pages, 16 KiB) straight from the page allocator.',
      'Example 3: `kmalloc_array(0x10000001, 16, GFP_KERNEL)` with a 32-bit size would need 0x100000010 bytes. kmalloc_array checks the multiplication and returns NULL. Writing `kmalloc(count * 16, …)` into a 32-bit variable would instead keep only 0x10: a 16-byte buffer for 268 million entries.',
    ],
    debug: {
      brief: 'A MODEL of a driver that allocates three buffers. The pool has room for two, and the program crashes on the third. Find the missing line.',
      code: "#include <stdio.h>\n#include <stddef.h>\n\n// MODEL: kmalloc with a tiny pool, so the third request fails.\nchar pool[2][64];\nint used = 0;\n\nchar *kmalloc_model(size_t size) {\n    if (size > 64 || used == 2)\n        return NULL;                    // out of memory\n    return pool[used++];\n}\n\nint main(void) {\n    for (int i = 0; i < 3; i++) {\n        char *buf = kmalloc_model(64);\n        buf[0] = 'x';                   // fill the buffer\n        printf(\"buffer %d ready\\n\", i);\n    }\n    return 0;\n}\n",
      hint: 'What does kmalloc_model return on the third call, and what happens to buf[0] then?',
      rootCause: 'The third request fails and returns NULL, but the code writes through buf without checking. In the kernel a NULL dereference is an oops ("BUG: kernel NULL pointer dereference") that kills the current task and can leave locks held.',
      fix: 'Check every result: if (!buf) { pr_err("out of memory\\n"); return -ENOMEM; } (here: break out of the loop), and free what was already allocated on the error path.',
    },
    quiz: [
      { q: 'kmalloc(150, GFP_KERNEL) succeeds. From which cache does the object come on x86-64?', options: ['kmalloc-192', 'kmalloc-256', 'kmalloc-150', 'kmalloc-128'], answer: 0, explain: '150 does not fit 128, and kmalloc-192 is the next class: one of the two non-power-of-two caches (96 and 192).' },
      { q: 'What is the largest kmalloc cache with 4 KiB pages in Linux 6.6?', options: ['kmalloc-8k', 'kmalloc-4k', 'kmalloc-4M', 'kmalloc-64k'], answer: 0, explain: 'KMALLOC_SHIFT_HIGH is PAGE_SHIFT + 1 = 13, so 8192 bytes. Larger requests go to the page allocator.' },
      { q: 'What should kernel code do when kmalloc returns NULL?', options: ['Clean up and return -ENOMEM', 'Retry in a loop until it succeeds', 'Use the pointer anyway: kmalloc never really fails', 'Call malloc instead'], answer: 0, explain: 'Allocations can fail; the caller undoes partial work and reports -ENOMEM. Looping forever can deadlock, and malloc does not exist in the kernel.' },
      { q: 'Why use kmalloc_array(n, size, flags) instead of kmalloc(n * size, flags)?', options: ['It returns NULL if n * size overflows', 'It zeroes the memory', 'It never fails', 'It uses vmalloc for big arrays'], answer: 0, explain: 'kmalloc_array checks the multiplication. Zeroing is kcalloc (kmalloc_array with __GFP_ZERO).' },
    ],
    practical: { task: 'kmalloc(40, GFP_KERNEL): name the cache that serves it (as it appears in /sys/kernel/slab).', accept: ['kmalloc-64'], hint: 'The classes go 8, 16, 32, 64, 96 …', explain: '40 does not fit 32, so it is rounded up to 64: kmalloc-64.' },
  }),

  L({
    id: 'm12-kmalloc.3', title: 'kzalloc',
    summary: 'kzalloc is kmalloc with __GFP_ZERO. The memory comes back filled with zero bytes, not whatever its previous user left.',
    prerequisites: ['m12-kmalloc.2'],
    intro: [
      "kmalloc does not clear the memory it returns. An object freed a moment ago by another part of the kernel is handed out again with its old bytes still in it. Those bytes may be anything: pointers, keys, another user's data. It is a hotel room nobody cleaned.",
      "**kzalloc**(size, flags) returns the memory filled with zeros. In Linux 6.6 it is simply `kmalloc(size, flags | __GFP_ZERO)`. **__GFP_ZERO** is one more GFP bit, asking the allocator to clear the object. The array version follows the same pattern: **kcalloc**(n, size, flags) is `kmalloc_array(n, size, flags | __GFP_ZERO)`.",
      "Most kernel code allocates structures with kzalloc. Every field starts as 0 or NULL, so a field the code forgets to set has a known value. **It matters most for memory copied to user space: leftover bytes there are an information leak.**",
    ],
    terms: [
      { term: 'kzalloc', meaning: 'kmalloc with __GFP_ZERO: returns zero-filled memory.' },
      { term: '__GFP_ZERO', meaning: 'The GFP bit that asks the allocator to clear the memory before returning it.' },
      { term: 'kcalloc', meaning: 'kmalloc_array with __GFP_ZERO: an overflow-checked, zeroed array.' },
      { term: 'Information leak', meaning: 'Old kernel data reaching user space because memory was not cleared before it was copied out.' },
    ],
    program: { code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL: one 16-byte slot that kmalloc hands out again after kfree.\n// kmalloc returns it as it is; kzalloc clears it first.\nchar slot[16];\n\nchar *kmalloc_model(void) { return slot; }               // contents left as they were\nchar *kzalloc_model(void) { memset(slot, 0, sizeof slot); return slot; }\n\nvoid show(const char *who, const char *p) {\n    printf(\"%-8s:\", who);\n    for (int i = 0; i < 8; i++)\n        printf(\" %02x\", (unsigned char)p[i]);\n    printf(\"\\n\");\n}\n\nint main(void) {\n    strcpy(kmalloc_model(), \"key=42\");      // an earlier user stores a secret, then kfree()\n    show(\"kmalloc\", kmalloc_model());       // the next kmalloc user sees the old bytes\n    show(\"kzalloc\", kzalloc_model());       // kzalloc: all zero\n    return 0;\n}\n", note: 'A user-space MODEL: one slot that is handed out again after kfree. The first user wrote "key=42". Watch the two dumps: kmalloc_model gives the bytes 6b 65 79 3d 34 32 ("key=42") back to the next user, kzalloc_model gives zeros.' },
    internals: [
      "**Clear.** Zeroing costs a memset of the whole object (the size class, not just what you asked for). That is cheap next to most bugs it prevents. For an object you will overwrite completely at once, plain kmalloc is fine.",
      "**Other allocators.** Dedicated caches have the same option: `kmem_cache_zalloc(cache, flags)` is `kmem_cache_alloc(cache, flags | __GFP_ZERO)`. Pages from the page allocator can be zeroed with `__GFP_ZERO` too, or with `get_zeroed_page(flags)`.",
      "**Stack copies.** kzalloc does not protect a structure built on the stack and copied to user space. Assigning the fields of a stack variable does not clear the padding bytes between them. The usual fix is to memset the whole variable before filling its fields.",
    ],
    experiments: [
      'Example 1: `struct conf *c = kzalloc(sizeof(*c), GFP_KERNEL);` gives c->count == 0 and c->name == NULL without writing them. Later code can test `if (c->name)` safely.',
      'Example 2: `u32 *tab = kcalloc(16, sizeof(*tab), GFP_KERNEL);` allocates 64 zeroed bytes. If the count were huge, it would return NULL instead of a short buffer.',
      'Example 3: in the program, the first user wrote 7 bytes ("key=42" and its terminating 0). slot[6] and slot[7] print 00 only because the model\'s slot started as a zeroed global. Real kmalloc memory has no such guarantee: every byte is whatever was there before.',
    ],
    debug: {
      brief: 'A MODEL of a driver answering an ioctl with an 8-byte name field. It writes "eth0" and copies all 8 bytes to user space. Look at the dump: what does the user receive after the name?',
      code: "#include <stdio.h>\n#include <string.h>\n\n// MODEL: a driver answers an ioctl with an 8-byte name field.\nchar slot[8];                                 // memory kmalloc hands out again\n\nchar *kmalloc_model(void) { return slot; }\n\nint main(void) {\n    strcpy(kmalloc_model(), \"pw=1234\");       // earlier owner, then kfree()\n\n    char *reply = kmalloc_model();            // BUG: old bytes are kept\n    strcpy(reply, \"eth0\");                    // the driver fills 5 bytes\n    printf(\"copy_to_user sends 8 bytes:\");\n    for (int i = 0; i < 8; i++)\n        printf(\" %02x\", (unsigned char)reply[i]);\n    printf(\"\\n\");\n    return 0;\n}\n",
      hint: 'Which bytes did the driver write, and where do the others come from?',
      rootCause: 'strcpy wrote 5 bytes ("eth0" and its 0). Bytes 5 and 6 still hold "34", the end of the previous owner\'s "pw=1234", because kmalloc does not clear memory. copy_to_user sends all 8, leaking old kernel data.',
      fix: 'Allocate with kzalloc (in the model: memset the slot before use), or copy only the bytes that were written.',
    },
    quiz: [
      { q: 'What is kzalloc(size, GFP_KERNEL) equivalent to in Linux 6.6?', options: ['kmalloc(size, GFP_KERNEL | __GFP_ZERO)', 'kmalloc(size, GFP_ATOMIC)', 'vmalloc(size)', 'kcalloc(size, 0, GFP_KERNEL)'], answer: 0, explain: 'kzalloc only adds __GFP_ZERO to the flags.' },
      { q: 'What does a freshly kmalloc-ed object contain before you write to it?', options: ['Whatever bytes its previous user left: unknown', 'All zeros', 'All 0x6b bytes', 'The size of the object'], answer: 0, explain: 'kmalloc does not clear memory. (0x6b appears only with slab poisoning enabled for debugging.)' },
      { q: 'Which call allocates a zeroed array of 10 elements with an overflow check?', options: ['kcalloc(10, sizeof(*p), GFP_KERNEL)', 'kmalloc(10 * sizeof(*p), GFP_KERNEL)', 'kmalloc_array(10, sizeof(*p), GFP_KERNEL)', 'kzalloc(10, GFP_KERNEL)'], answer: 0, explain: 'kcalloc is kmalloc_array plus __GFP_ZERO. kmalloc_array checks overflow but does not zero; kzalloc(10, …) allocates only 10 bytes.' },
    ],
    practical: { task: 'Name the GFP bit that kzalloc adds to the flags.', accept: ['__gfp_zero', 'gfp_zero'], hint: 'Its name says what it does to the memory.', explain: '__GFP_ZERO: the allocator clears the object before returning it.' },
  }),

  L({
    id: 'm12-kmalloc.4', title: 'vmalloc',
    summary: 'vmalloc builds a large buffer from single pages anywhere in RAM and maps them at consecutive virtual addresses. It may sleep, and the buffer is not physically contiguous.',
    prerequisites: ['m12-kmalloc.3'],
    intro: [
      "kmalloc needs one physically contiguous block. For a few kilobytes that is easy. But on a system that has run for weeks, free memory is scattered in small pieces. That is **fragmentation**: a 4 MiB physically contiguous block may not exist even though far more than 4 MiB is free.",
      "**vmalloc / vfree** solve this for large buffers. vmalloc(size) takes single pages from anywhere in RAM and maps them at consecutive virtual addresses in a separate part of the kernel's address space, the **vmalloc area**. The CPU sees one buffer that is **virtually contiguous**; physically it is scattered. Free it with vfree(ptr).",
      "**vmalloc always uses GFP_KERNEL, so it may sleep: call it only in process context.** And because the pages are not physically contiguous, a device cannot be pointed at a vmalloc buffer as one block for DMA. **kvmalloc / kvfree** combine both: kvmalloc(size, flags) tries kmalloc first and falls back to vmalloc when that fails, and kvfree frees the result.",
    ],
    terms: [
      { term: 'Fragmentation', meaning: 'Free memory scattered in small pieces, so a large contiguous block is unavailable although the total is enough.' },
      { term: 'vmalloc / vfree', meaning: 'Allocate (and free) memory that is contiguous only in virtual addresses, built from individual pages.' },
      { term: 'Virtually contiguous', meaning: 'Consecutive virtual addresses, which page tables may map to scattered physical pages.' },
      { term: 'vmalloc area', meaning: 'The range of kernel virtual addresses (VMALLOC_START to VMALLOC_END) used for vmalloc mappings.' },
      { term: 'kvmalloc / kvfree', meaning: 'Try kmalloc, fall back to vmalloc; kvfree frees either kind.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: 8 physical page frames; 1 = in use. Free memory is fragmented.\nint frame[8] = {1, 0, 1, 0, 0, 1, 0, 1};\n\n// kmalloc of n pages needs n CONSECUTIVE free frames.\nint kmalloc_pages(int n) {\n    for (int s = 0; s + n <= 8; s++) {\n        int run = 0;\n        while (run < n && !frame[s + run]) run++;\n        if (run == n) return s;\n    }\n    return -1;\n}\n\nint main(void) {\n    printf(\"kmalloc, 3 pages: %s\\n\", kmalloc_pages(3) < 0 ? \"NULL (no 3 free frames in a row)\" : \"ok\");\n    printf(\"vmalloc, 3 pages:\\n\");\n    int vpage = 0;                               // consecutive VIRTUAL pages ...\n    for (int f = 0; f < 8 && vpage < 3; f++)     // ... mapped to ANY free frames\n        if (!frame[f]) {\n            frame[f] = 1;\n            printf(\"  virtual page %d -> frame %d\\n\", vpage++, f);\n        }\n    return 0;\n}\n", note: 'A user-space MODEL with 8 physical page frames, 1 = in use. kmalloc_pages needs a run of consecutive free frames and finds none of length 3. The vmalloc loop takes any free frames, one per virtual page: virtual pages 0, 1, 2 are consecutive, frames 1, 3, 4 are not. (Real kmalloc would also round 3 pages up to an order-2 block of 4.)' },
    internals: [
      "**Reserve and map.** In Linux 6.6 `vmalloc(size)` is `__vmalloc_node(size, 1, GFP_KERNEL, NUMA_NO_NODE, …)`. It reserves a range in the vmalloc area, allocates the pages, and writes kernel page-table entries for them.",
      "**Cost.** That is slower than kmalloc, and each access may need more TLB entries. So vmalloc suits large, long-lived buffers that only the CPU touches: module code, firmware images, big tables.",
      "**Fall back.** `kvmalloc_node()` in mm/util.c (6.6): for sizes above PAGE_SIZE it first calls kmalloc with `__GFP_NOWARN` and `__GFP_NORETRY` added, so the attempt is quick and quiet. If that fails and the flags allow blocking, it calls the vmalloc path. For non-sleeping flags such as GFP_ATOMIC it returns NULL, since vmalloc cannot work without sleeping. For sizes up to one page it never falls back.",
      "**Observe.** On this course machine `/proc/meminfo` showed `VmallocUsed: 153768 kB` (machine-specific; it changes with loaded modules).",
    ],
    experiments: [
      'Example 1: `fw = vmalloc(4 * 1024 * 1024);` in a driver\'s probe gets a 4 MiB firmware buffer from 1024 single pages. `kmalloc(4 * 1024 * 1024, GFP_KERNEL)` would need an order-10 block, which /proc/buddyinfo often shows as 0 on a busy system.',
      'Example 2: `buf = kvmalloc(n * sizeof(*buf), GFP_KERNEL);` gets kmalloc memory when n is small or memory is plentiful, and vmalloc memory otherwise. The caller does not need to know which: it frees with `kvfree(buf)`.',
      'Example 3: in the program, mark frame 6 free and frame 4 used (`frame[] = {1,0,1,0,1,1,0,1}`). vmalloc now maps virtual pages 0, 1, 2 to frames 1, 3, 6: still one contiguous buffer for the CPU.',
    ],
    debug: {
      brief: 'A MODEL: a driver vmallocs a 2-page buffer and gives the device the physical address of its first page, telling it to write 2 pages. Run it: whose memory does the device overwrite?',
      code: "#include <stdio.h>\n\n// MODEL: a vmalloc buffer of 2 pages is handed to a device for DMA.\n// Frames 0 and 2 belong to another driver (owner 9); ours are owner 1.\nint owner[6] = {9, 0, 9, 0, 0, 0};        // physical frames: 0 = free, else the owner\n\nint main(void) {\n    int map[2];                           // vmalloc: virtual page -> any free frame\n    int v = 0;\n    for (int f = 0; f < 6 && v < 2; f++)\n        if (!owner[f]) { owner[f] = 1; map[v++] = f; }\n    printf(\"vmalloc: virtual 0 -> frame %d, virtual 1 -> frame %d\\n\", map[0], map[1]);\n\n    int start = map[0];                   // BUG: device gets one start address\n    for (int f = start; f < start + 2; f++)\n        printf(\"device writes frame %d (owner %d)%s\\n\", f, owner[f],\n               owner[f] == 1 ? \"\" : \"  <- not our memory!\");\n    return 0;\n}\n",
      hint: 'Are frames 1 and 3 next to each other?',
      rootCause: 'A vmalloc buffer is only virtually contiguous. The device works with physical (DMA) addresses and writes 2 consecutive frames from frame 1, so the second page lands in frame 2, which belongs to another driver: silent memory corruption.',
      fix: 'For a buffer a device accesses as one block, use kmalloc or the DMA API (dma_alloc_coherent); for vmalloc memory, map each page separately with a scatter-gather list.',
    },
    quiz: [
      { q: 'A driver needs a 4 MiB buffer that only the CPU reads, allocated once at probe time. Which allocator fits best?', options: ['vmalloc or kvmalloc', 'kmalloc with GFP_ATOMIC', 'A local array on the stack', 'kzalloc in a loop of 4096 calls'], answer: 0, explain: '4 MiB of physically contiguous memory may be unavailable; vmalloc only needs single pages. The kernel stack is about 16 KiB on x86-64.' },
      { q: 'May vmalloc be called while holding a spinlock?', options: ['No: it uses GFP_KERNEL and may sleep', 'Yes: it never sleeps', 'Yes, if the size is a multiple of the page size', 'Only on x86-64'], answer: 0, explain: 'vmalloc allocates with GFP_KERNEL and edits page tables; it may sleep, so it is for process context only.' },
      { q: 'kvmalloc(1 MiB, GFP_ATOMIC) cannot get a physically contiguous block. What happens in Linux 6.6?', options: ['It returns NULL: vmalloc is not used for non-sleeping flags', 'It falls back to vmalloc', 'It sleeps until memory is free', 'It returns ZERO_SIZE_PTR'], answer: 0, explain: 'kvmalloc_node only falls back when gfpflags_allow_blocking(flags) is true.' },
      { q: 'Which statement about vmalloc memory is true?', options: ['It is virtually contiguous but its pages may be scattered in RAM', 'It is always physically contiguous', 'It comes from the kmalloc-8k cache', 'It is freed with kfree'], answer: 0, explain: 'That is the point of vmalloc; it is freed with vfree (or kvfree).' },
    ],
    practical: { task: 'Which function frees a buffer that came from kvmalloc?', accept: ['kvfree', 'kvfree()'], hint: 'It has the same prefix as the allocator.', explain: 'kvfree checks whether the address is in the vmalloc area and calls vfree or kfree.' },
  }),

  L({
    id: 'm12-kmalloc.5', title: 'Matching release',
    summary: 'Every allocation is freed exactly once, by its matching function: kfree for kmalloc and kzalloc, vfree for vmalloc, kvfree for kvmalloc.',
    prerequisites: ['m12-kmalloc.4'],
    intro: [
      "The kernel has no garbage collector, and unloading a module does not free its memory. Memory never released is a **memory leak**, lost until reboot. **Every allocation is released exactly once, by the matching function.** **kfree** frees memory from kmalloc, kzalloc, kmalloc_array and kcalloc. **vfree** frees memory from vmalloc. **kvfree** frees memory from kvmalloc, which may be either kind.",
      "The pairs are not interchangeable. kfree finds the object's page by arithmetic that is valid only for kmalloc addresses, so kfree on a vmalloc pointer works on the wrong page. vfree looks the address up in its list of vmalloc areas. Given a kmalloc pointer, it finds nothing and prints a warning.",
      "All three accept NULL and do nothing. That keeps error paths short: free everything in reverse order without testing each pointer. Freeing twice is a **double free**, which corrupts the allocator's lists. So after freeing, set the pointer to NULL if it stays reachable: a second free becomes harmless, and a later use crashes clearly instead of reading reused memory.",
    ],
    terms: [
      { term: 'kfree', meaning: 'Frees memory from kmalloc, kzalloc, kmalloc_array and kcalloc.' },
      { term: 'vfree', meaning: 'Frees memory from vmalloc.' },
      { term: 'kvfree', meaning: 'Frees memory from kvmalloc: calls vfree for a vmalloc address, otherwise kfree.' },
      { term: 'Memory leak', meaning: 'Memory that is never freed; in the kernel it stays lost until reboot.' },
      { term: 'Double free', meaning: 'Freeing the same allocation twice, which corrupts the allocator\'s lists.' },
    ],
    program: { code: "#include <stdio.h>\n\n// MODEL: kernel addresses as small numbers. kmalloc memory lies in the direct\n// map, vmalloc memory in its own address range. kvfree picks the right free.\n#define VMALLOC_START 1000\n#define VMALLOC_END   2000\n\nint is_vmalloc_addr(int addr) { return addr >= VMALLOC_START && addr < VMALLOC_END; }\n\nvoid kvfree(int addr) {\n    if (addr == 0)\n        printf(\"kvfree(NULL): nothing to do\\n\");\n    else if (is_vmalloc_addr(addr))\n        printf(\"kvfree(%d): vmalloc range -> vfree\\n\", addr);\n    else\n        printf(\"kvfree(%d): direct map -> kfree\\n\", addr);\n}\n\nint main(void) {\n    int small = 120;       // kvmalloc(64, GFP_KERNEL): kmalloc succeeded\n    int big = 1400;        // kvmalloc(4 MiB, GFP_KERNEL): fell back to vmalloc\n    kvfree(small);\n    kvfree(big);\n    kvfree(0);\n    return 0;\n}\n", note: 'A user-space MODEL of kvfree: addresses are small numbers, and 1000 to 1999 stand for the vmalloc area. The real kvfree (mm/util.c, Linux 6.6) is exactly this test: if (is_vmalloc_addr(addr)) vfree(addr); else kfree(addr);. Watch the third call: NULL is accepted and ignored.' },
    internals: [
      "**kfree.** kfree (mm/slab_common.c, 6.6) returns at once for NULL or ZERO_SIZE_PTR. Then it calls `virt_to_folio(object)` to find the page and, from it, the slab cache. virt_to_folio is valid only for addresses in the kernel's direct mapping of RAM, where kmalloc memory lives. For a vmalloc address it yields an unrelated page descriptor, and what follows is memory corruption or an oops.",
      "**vfree.** vfree (mm/vmalloc.c, 6.6) removes the vm area that starts at the address. If none exists it warns `Trying to vfree() nonexistent vm area (%p)`. If the pointer is not page-aligned, which a kmalloc pointer usually is not, it warns `Trying to vfree() bad address (%p)`. vfree may sleep; called from interrupt context, it defers the work with vfree_atomic.",
      "**Find the bugs.** kmemleak (CONFIG_DEBUG_KMEMLEAK) finds leaks; KASAN or slub_debug find double frees and use-after-free. A common structure is the goto-based error path, `err_free_b: kfree(b); err_free_a: kfree(a); return ret;`, which releases in the reverse order of allocation.",
    ],
    experiments: [
      'Example 1: `a = kzalloc(64, GFP_KERNEL); b = vmalloc(1 << 20); if (!a || !b) { vfree(b); kfree(a); return -ENOMEM; }` is correct even when only one allocation failed, because vfree(NULL) and kfree(NULL) do nothing.',
      'Example 2: `t = kvmalloc(size, GFP_KERNEL); … kfree(t);` is a bug whenever kvmalloc fell back to vmalloc, which may happen only on a busy machine. Always pair kvmalloc with kvfree.',
      'Example 3: `kfree(p); kfree(p);` frees the same object twice. The second free puts it on the cache\'s free list again, so two later kmalloc calls can return the same memory. Writing `kfree(p); p = NULL;` makes the second kfree a no-op.',
    ],
    debug: {
      brief: 'A MODEL of kfree finding an object\'s page by direct-map arithmetic. The driver frees a kmalloc object and a vmalloc table with kfree. Run it and explain the second line.',
      code: "#include <stdio.h>\n\n// MODEL: kfree finds an object's page by arithmetic that is only valid in the\n// direct map (addresses 0..999 here, 100 per page). vmalloc memory is elsewhere.\n#define PAGE 100\n#define DIRECT_PAGES 10\n\nvoid kfree_model(int addr) {\n    int page = addr / PAGE;               // like virt_to_page(): direct map only\n    if (page < DIRECT_PAGES)\n        printf(\"kfree(%d): object in page %d, returned to its cache\\n\", addr, page);\n    else\n        printf(\"kfree(%d): page %d does not describe this memory\\n\", addr, page);\n}\n\nint main(void) {\n    int obj = 340;                        // from kmalloc\n    int table = 1400;                     // from vmalloc(4 MiB)\n    kfree_model(obj);\n    kfree_model(table);                   // BUG: should be vfree(table)\n    return 0;\n}\n",
      hint: 'Where does vmalloc memory live, and what does addr / PAGE compute for it?',
      rootCause: 'table came from vmalloc, outside the direct map. kfree computes a page number that is only valid for direct-map addresses (like virt_to_page in the kernel), so it gets page 14, which does not describe this memory. In the kernel this corrupts an unrelated page or oopses.',
      fix: 'vfree(table); or allocate with kvmalloc and free with kvfree, which checks is_vmalloc_addr first.',
    },
    quiz: [
      { q: 'Which function frees memory from kcalloc?', options: ['kfree', 'vfree', 'free', 'kmem_cache_free'], answer: 0, explain: 'kcalloc is kmalloc_array with __GFP_ZERO, so its memory comes from kmalloc and is freed with kfree.' },
      { q: 'What does kfree(NULL) do?', options: ['Nothing', 'Oopses with a NULL dereference', 'Prints a warning', 'Frees the last allocation'], answer: 0, explain: 'kfree returns at once for NULL and ZERO_SIZE_PTR, as vfree and kvfree do for NULL.' },
      { q: 'How does kvfree decide between vfree and kfree in Linux 6.6?', options: ['It checks is_vmalloc_addr(addr)', 'It looks up the size of the allocation', 'It tries kfree and then vfree', 'The caller passes a flag'], answer: 0, explain: 'mm/util.c: if (is_vmalloc_addr(addr)) vfree(addr); else kfree(addr);' },
      { q: 'A module allocates a buffer with vmalloc in init and never frees it. What happens when the module is unloaded?', options: ['The memory stays allocated until reboot (a leak)', 'The kernel frees it automatically', 'rmmod refuses to unload the module', 'The kernel oopses at once'], answer: 0, explain: 'The kernel does not track which module allocated what; the memory is simply lost.' },
    ],
    practical: { task: 'A pointer came from vmalloc. Name the function that must free it.', accept: ['vfree', 'vfree()'], hint: 'kfree works only for kmalloc memory.', explain: 'vfree removes the vmalloc area and frees its pages (kvfree would also work, by calling vfree).' },
  }),
];
