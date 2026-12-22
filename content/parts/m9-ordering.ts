import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 9, status: 'ready' });

// m9-ordering split into 2 one-idea lessons: ordering (acquire/release message passing) and fences
// (store buffering, the one reordering x86 does). Both programs use threads, so both are realOnly.
// Programs print only guaranteed results; the store-buffering counts measured on the course machine
// are quoted in the text, never printed by a program.
export const parts: Lesson[] = [
  L({
    id: 'm9-ordering.1', title: 'Ordering: acquire and release',
    summary: 'Compilers and CPUs may reorder memory accesses. A release store paired with an acquire load guarantees that a reader who sees the flag also sees the data written before it.',
    prerequisites: ['m9-atomics'],
    intro: [
      'You write `data = 42; ready = 1;` and expect another thread that sees `ready == 1` to also see `data == 42`. Without the right instructions, **neither the compiler nor the CPU promises that**. Both may **reorder** memory accesses: perform them, or make them visible to other cores, in a different order than the program text. One thread never notices, because every reordering keeps single-threaded behaviour the same. Another thread can.',
      '**Memory ordering** is the set of rules for when one thread\'s accesses become visible to others. C11 lets you state the order you need through the memory order argument of the `_explicit` atomic functions. A **release store**, `atomic_store_explicit(&ready, 1, memory_order_release)`, guarantees that every write the thread made before it is visible to whoever reads that stored value. An **acquire load**, `atomic_load_explicit(&ready, memory_order_acquire)`, that reads the released value guarantees that everything after it in the reading thread sees those writes.',
      'Together they give **message passing**, like sealing a letter before raising the mailbox flag: write the data, release-store the flag; acquire-load the flag, and once it reads 1, read the data. The data itself can be a plain variable, because the flag publishes it. **memory_order_relaxed** is the opposite end: the access is still atomic (no torn values), but it orders nothing else.',
    ],
    terms: [
      { term: 'Memory ordering', meaning: 'The rules for the order in which one thread\'s memory accesses become visible to other threads.' },
      { term: 'Reordering', meaning: 'Performing or making visible memory accesses in a different order than the program text; done by compilers and CPUs.' },
      { term: 'Release store', meaning: 'An atomic store that publishes every write the thread made before it.' },
      { term: 'Acquire load', meaning: 'An atomic load that, on reading a released value, makes the writes before that release visible to the code after it.' },
      { term: 'Message passing', meaning: 'Write data, release-store a flag; acquire-load the flag, then read the data.' },
      { term: 'memory_order_relaxed', meaning: 'Atomic, but no ordering guarantee relative to other memory accesses.' },
    ],
    program: { realOnly: true, note: 'The writer thread stores 42 into the plain variable data and then release-stores ready = 1. main spins on an acquire load of ready and then reads data. The last line always prints data = 42: once the acquire load has read the 1 written by the release store, every write before that store is visible. In the System calls tab the only interesting call is the clone3 that starts the writer thread; the ordering itself costs no system call.', code: String.raw`#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

static int data = 0;                 // plain variable: the message
static atomic_int ready = 0;         // the flag that publishes it

static void *writer(void *arg) {
    (void)arg;
    data = 42;                                               // 1. write the message
    atomic_store_explicit(&ready, 1, memory_order_release);  // 2. publish it
    return NULL;
}

int main(void) {
    pthread_t w;
    pthread_create(&w, NULL, writer, NULL);
    while (atomic_load_explicit(&ready, memory_order_acquire) == 0)
        ;                                                    // wait for the flag
    printf("reader saw ready = 1, data = %d\n", data);       // always 42
    pthread_join(w, NULL);
    return 0;
}
` },
    internals: [
      '**Compiler.** The compiler reorders accesses and keeps values in registers according to the C abstract machine. That machine promises only single-thread behaviour unless you use atomics or locks.',
      '**CPU.** The CPU executes out of order and buffers stores. A memory order constrains both layers: gcc emits whatever instructions the CPU needs and also stops moving accesses across the atomic operation.',
      '**Instructions.** What gcc 13.3 emits on x86-64 at -O2 (checked with objdump on the course machine): a release store and an acquire load are both a plain `mov`. x86-64 already keeps stores in order with other stores and loads in order with other loads, so there release/acquire only restrict the compiler. On ARM64, a weaker architecture, the same C code becomes `stlr` (store-release) and `ldar` (load-acquire).',
      '**Pairing.** Acquire/release orders accesses only between the thread that released and a thread that acquired **that value**. A reader that reads data without first seeing ready == 1 gets no guarantee at all. Mutexes and condition variables give the same guarantee internally: unlocking is a release, locking is an acquire.',
    ],
    experiments: [
      'Example 1: writer `data = 42;` then `atomic_store_explicit(&ready, 1, memory_order_release);`. Reader `while (atomic_load_explicit(&ready, memory_order_acquire) == 0) ;`, then reads data. The reader leaves the loop only after reading 1, and that 1 came from the release store, so data is guaranteed to be 42.',
      'Example 2: change both to `memory_order_relaxed`. The program may now print `data = 0`, because nothing orders the write of data with the write of ready. On the course machine (x86-64, -O0) 200 runs of that version all printed 42. x86 happens not to reorder two stores, but the C program is still wrong, and on ARM64 it can fail.',
      'Example 3: the reader does `int d = data;` first and then waits for the flag. The acquire load now comes after the read of data, so it orders nothing for that read: d can be 0. Read the data after the acquire load that saw the flag.',
      'Change the writer to store `data = 7` and run it. The last line follows the data, because the flag publishes whatever was written before it.',
    ],
    debug: {
      brief: 'A program uses a plain `static int ready;` as the flag: the writer thread sets `data = 42; ready = 1;` and main spins with `while (ready == 0) ;` before printing data. Compiled with gcc -O0 it prints `data = 42`. Compiled with gcc -O2 it never finishes: main spins forever although the writer set ready = 1. Why?',
      hint: 'At -O2, how often does the loop actually read ready from memory?',
      rootCause: 'ready is a plain int written by one thread and read by another without synchronization: a data race, which is undefined behaviour. At -O2 gcc assumes no other thread changes it, reads it once, and turns the loop into a jump to itself. objdump of gcc 13.3 -O2 output (AT&T syntax) on the course machine:\n```\n110b:  mov    0x2f03(%rip),%eax   # load ready once\n1111:  test   %eax,%eax\n1113:  jne    1120 <main+0x40>\n1115:  jmp    1115 <main+0x35>    # jumps to itself forever\n```\nAt -O0 every iteration reloads ready, so it happens to work. `volatile` would force the reload but still gives no ordering for data.',
      fix: 'Declare `static atomic_int ready;`, write it with `atomic_store_explicit(&ready, 1, memory_order_release)` and spin on `atomic_load_explicit(&ready, memory_order_acquire)`. That fixes the compiler problem and orders data. Better still, wait on a condition variable instead of spinning.',
    },
    quiz: [
      { q: 'Writer: `data = 42;` then a release store of ready = 1. Reader: an acquire load of ready reads 1, then the reader reads data. What can it read?', options: ['Only 42', '0 or 42', 'Any value', 'Nothing: reading data is undefined'], answer: 0, explain: 'The acquire load read the value written by the release store, so it synchronizes with it: every write before the release is visible, and data is 42.' },
      { q: 'What does gcc emit on x86-64 for `atomic_load_explicit(&f, memory_order_acquire)`?', options: ['A plain mov', 'mfence followed by mov', 'lock xadd', 'xchg'], answer: 0, explain: 'x86-64 loads are not reordered with later loads or stores, so a plain mov is enough; the memory order only stops the compiler from moving later accesses before it.' },
      { q: 'Which memory order makes an atomic access indivisible but orders no other memory access?', options: ['memory_order_relaxed', 'memory_order_release', 'memory_order_acquire', 'memory_order_seq_cst'], answer: 0, explain: 'Relaxed operations are still atomic, but give no ordering with respect to other variables.' },
      { q: 'Both threads use memory_order_relaxed for the flag in the message-passing program. On x86-64 every test run printed 42. Is the program correct C?', options: ['No: it is allowed to read stale data, and can on weaker CPUs such as ARM64', 'Yes: x86-64 never reorders, so it is correct', 'Yes: relaxed is the same as release/acquire', 'No: relaxed atomics do not compile with gcc'], answer: 0, explain: 'Correctness is decided by the C memory model, not by one CPU. Relaxed gives no ordering; passing tests on x86 prove nothing.' },
    ],
    practical: { task: 'Name the C11 memory order you use for the store that publishes data to another thread (the partner of acquire).', accept: ['memory_order_release', 'release'], hint: 'acquire on the loading side, ... on the storing side.', explain: 'A release store pairs with an acquire load that reads its value: everything written before the release is visible after the acquire.' },
  }),

  L({
    id: 'm9-ordering.2', title: 'Fence: the store-buffering test',
    summary: 'x86-64 lets a load overtake an earlier store to another address. A seq_cst fence between them forbids that; acquire/release cannot.',
    prerequisites: ['m9-ordering.1'],
    intro: [
      'x86-64 is a fairly strong architecture. Its memory model is **TSO** (total store order): loads are not reordered with other loads, and stores are not reordered with other stores. **The one reordering other cores can see is store → load.** Each core puts its stores into a private **store buffer**, an outbox, and lets later loads read memory before the outbox has drained.',
      'The classic **store-buffering test** exposes it; such a tiny probe program is a **litmus test**. x and y start at 0. Thread 1 runs `x = 1; r1 = y;` and thread 2 runs `y = 1; r2 = x;` (relaxed atomics). In every one-at-a-time interleaving of those four statements, at least one load sees a 1. Yet r1 = r2 = 0 happens: both stores still wait in the store buffers while both loads read memory.',
      'A **fence / barrier** forbids certain reorderings across it. `atomic_thread_fence(memory_order_seq_cst)` between the store and the load is a full fence: the store must be visible before the load runs. With that **seq_cst** fence in both threads, C11 forbids r1 = r2 = 0. Release and acquire do not help here: they never stop a later load from overtaking a store.',
    ],
    terms: [
      { term: 'TSO', meaning: 'Total store order, x86\'s memory model: the only reordering other cores can see is a store followed by a later load of a different address.' },
      { term: 'Store buffer', meaning: 'A per-core queue of stores waiting to be written to the cache; later loads of the same core may run before it drains.' },
      { term: 'Fence / barrier', meaning: 'An instruction, or C11 atomic_thread_fence, that prevents certain reorderings across it.' },
      { term: 'seq_cst', meaning: 'Sequentially consistent: all such operations appear in one total order agreed by all threads. The default for atomic_store, atomic_load and the other non-_explicit functions.' },
      { term: 'Litmus test', meaning: 'A tiny multi-threaded program whose possible outcomes show what a memory model allows.' },
    ],
    program: { realOnly: true, note: 'Each round starts two threads: thread i stores 1 to v[i], runs a seq_cst fence, then loads the other variable. main joins both and counts the rounds where both loads read 0. With the fences that outcome is forbidden, so the count is 0 on every run. The program does not show the reordering itself: a fresh pair of threads per round almost never overlaps, so even without the fences this program printed 0 on the course machine. The measured reorderings are quoted in the internals.', code: String.raw`#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

static atomic_int v[2];                  // v[0] is x, v[1] is y
static int r[2], id[2] = {0, 1};         // r: what each thread loaded
static void *thread(void *arg) {
    int me = *(int *)arg, other = 1 - me;
    atomic_store_explicit(&v[me], 1, memory_order_relaxed);       // store mine
    atomic_thread_fence(memory_order_seq_cst);                     // full fence
    r[me] = atomic_load_explicit(&v[other], memory_order_relaxed); // load the other
    return NULL;
}

int main(void) {
    int both_zero = 0;
    for (int round = 0; round < 500; round++) {
        pthread_t th[2];
        atomic_store(&v[0], 0); atomic_store(&v[1], 0);
        for (int i = 0; i < 2; i++) pthread_create(&th[i], NULL, thread, &id[i]);
        for (int i = 0; i < 2; i++) pthread_join(th[i], NULL);
        if (r[0] == 0 && r[1] == 0) both_zero++;
    }
    printf("with fences: both loads read 0 in %d of 500 rounds\n", both_zero);
}
` },
    internals: [
      '**Measure.** Measured on the course machine (Intel Xeon E5-2696 v4, 24 CPUs, gcc 13.3, -O0) with the overview lesson\'s harness, which keeps two threads spinning and starts 20 000 rounds at the same instant. Without fences, both loads read 0 in between 986 and 16 123 of 20 000 rounds over 10 runs; the count changes from run to run and can be 0 on a busy or single-CPU machine. With seq_cst fences it was 0 of 20 000 in all 10 runs, and that one is guaranteed.',
      '**Instructions.** What gcc 13.3 emits on x86-64 at -O2 (objdump): `atomic_thread_fence(memory_order_seq_cst)` becomes `lock or QWORD PTR [rsp],0x0`, a locked instruction that waits until the store buffer has drained (`mfence` does the same). A seq_cst store (`atomic_store`) becomes `xchg`, which is implicitly locked.',
      '**Free fences.** Release, acquire and acq_rel fences emit **no instruction** on x86-64. They only stop the compiler, because TSO already gives those orders.',
      '**Where fences matter.** Most code never needs explicit fences: mutexes, condition variables and the default seq_cst atomics already include the ordering they need. Explicit fences matter in lock-free code and in the kernel, where `smp_mb()` is the full barrier. Device drivers face the same problem with hardware: a driver writes a DMA descriptor and then a "doorbell" register, with a write barrier (`wmb()` or `dma_wmb()`) between them so the device sees the descriptor first.',
    ],
    experiments: [
      'Example 1: thread 1 `x = 1; r1 = y;`, thread 2 `y = 1; r2 = x;`, all relaxed, x and y start at 0. Possible results include r1 = 0, r2 = 1 and r1 = 1, r2 = 0 (one thread ran first) and r1 = r2 = 1 (they overlapped). r1 = r2 = 0 is also allowed, and x86 produces it: both stores sit in store buffers while both loads read the old 0s.',
      'Example 2: put `atomic_thread_fence(memory_order_seq_cst);` between the store and the load in both threads. Now each store is visible before its thread\'s load runs, so at least one load must see a 1: r1 = r2 = 0 is impossible. On x86-64 each fence is one `lock or QWORD PTR [rsp],0x0`.',
      'Example 3: use `atomic_thread_fence(memory_order_acq_rel)` instead. gcc emits no instruction for it on x86-64, and the store buffer still lets each load overtake its store. With that change the overview\'s 20 000-round harness reported both-zero in 164, 2 422 and 15 509 rounds in three runs on the course machine.',
      'Replace the relaxed store, fence and load with the default `atomic_store(&v[me], 1)` and `atomic_load(&v[other])` (seq_cst). Both-zero is forbidden again: seq_cst stores and loads are in one total order. gcc implements the store with xchg.',
    ],
    debug: {
      brief: 'A lock-free handshake has two threads, each setting its own "I want to enter" flag and then reading the other\'s: `atomic_store_explicit(&mine, 1, memory_order_release); if (atomic_load_explicit(&theirs, memory_order_acquire) == 0) enter();`. Under load, both threads sometimes enter at the same time. Release and acquire are "the strong orders", so what is missing?',
      hint: 'Which pair of accesses must not be reordered here: store then store, load then load, or store then load?',
      rootCause: 'This is the store-buffering pattern. The code needs the store to mine to be visible before the load of theirs, a store → load order. Release orders earlier accesses before the store; acquire orders later accesses after the load; neither stops a later load from overtaking an earlier store. On x86-64 both compile to a plain mov, each store waits in its core\'s store buffer, both loads read 0 and both threads enter.',
      fix: 'Put `atomic_thread_fence(memory_order_seq_cst);` between the store and the load in both threads, or make both the store and the load seq_cst (`atomic_store` / `atomic_load`). Better: use a mutex, which already contains the needed ordering.',
    },
    quiz: [
      { q: 'On x86-64, which reordering of one thread\'s accesses can other cores observe?', options: ['A store followed by a load of a different address', 'A load followed by a load', 'A store followed by a store', 'None at all'], answer: 0, explain: 'TSO allows only store → load reordering, because of the store buffer. That is exactly what the store-buffering test exposes.' },
      { q: 'What does gcc 13 emit on x86-64 for `atomic_thread_fence(memory_order_seq_cst)` at -O2?', options: ['lock or QWORD PTR [rsp],0x0', 'Nothing', 'A plain mov', 'pause'], answer: 0, explain: 'A locked instruction acts as a full barrier: the store buffer drains before later loads run. mfence would also work.' },
      { q: 'In the store-buffering test both threads put a seq_cst fence between their store and their load. Can both loads read 0?', options: ['No, never', 'Yes, on x86-64 only', 'Yes, but only at -O2', 'Only if the threads run on the same core'], answer: 0, explain: 'The fences forbid the outcome on every C11 implementation: one fence comes first in the total order, so the other thread\'s load must see that thread\'s store.' },
      { q: 'What does gcc emit on x86-64 for `atomic_thread_fence(memory_order_release)`?', options: ['No instruction (it only restricts the compiler)', 'mfence', 'lock or QWORD PTR [rsp],0x0', 'sfence'], answer: 0, explain: 'TSO already keeps earlier accesses before later stores, so a release fence needs no instruction; it only stops the compiler from moving accesses across it.' },
    ],
    practical: { task: 'Write the C11 call that puts a full (sequentially consistent) fence between a store and a later load.', accept: ['atomic_thread_fence(memory_order_seq_cst);', 'atomic_thread_fence(memory_order_seq_cst)'], hint: 'atomic_thread_fence takes one memory order argument.', explain: 'atomic_thread_fence(memory_order_seq_cst) is the full fence; on x86-64 gcc turns it into lock or QWORD PTR [rsp],0x0.' },
  }),
];
