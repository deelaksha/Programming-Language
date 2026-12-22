import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 9, status: 'ready' });

// m9-atomics split into 2 parts: spinlock, atomic operation. Both programs run for real (threads, stdatomic)
// and print only totals the lock or the atomic guarantees. Assembly quoted from gcc 13.3 -O2 on x86-64 Ubuntu.
export const parts: Lesson[] = [
  L({
    id: 'm9-atomics.1', title: 'Spinlock',
    summary: 'A spinlock is a lock built from one atomic test-and-set. A thread that finds it taken keeps retrying (spins) instead of sleeping.',
    prerequisites: ['m9-sync'],
    intro: [
      'A mutex puts a waiting thread to sleep. A **spinlock** does not. A thread that finds it taken keeps trying in a loop, **spinning**, until it is free. This **busy-waiting** burns CPU time. It pays off only when the critical section is a few instructions long and the holder runs on another core, or where sleeping is not allowed, such as interrupt handlers in the Linux kernel. User programs usually prefer a mutex.',
      'The lock is one flag: clear means free, set means taken. Taking it needs an **atomic operation**, one no other thread can see half-done: "set the flag and tell me what it was before". That is **test-and-set**. C11\'s `<stdatomic.h>` provides it for the type **atomic_flag**: `atomic_flag_test_and_set(&f)` sets the flag and returns its old value in one indivisible step.',
      'The rule: **old value false = the lock was free and you now hold it; old value true = someone else holds it, so try again.** Unlocking is `atomic_flag_clear(&f)`.',
      'In the program four threads each add 2 to a shared total 20000 times, always inside the spinlock. The total is exact.',
    ],
    terms: [
      { term: 'Spinlock', meaning: 'A lock that busy-waits (loops) until it is free, instead of sleeping.' },
      { term: 'Atomic operation', meaning: 'An operation no other thread can see half-done.' },
      { term: 'atomic_flag', meaning: 'C11\'s simplest atomic type, guaranteed lock-free. Supports test_and_set and clear.' },
      { term: 'Test-and-set', meaning: 'Atomically set a flag and return its previous value.' },
      { term: 'Busy-waiting', meaning: 'Waiting in a loop that keeps checking, instead of sleeping.' },
    ],
    program: { realOnly: true, note: 'Runs for real. spin_lock loops on atomic_flag_test_and_set until it returns false (the flag was free). Because only one thread at a time gets past it, no += 2 is lost: 4 × 20000 × 2 = 160000 on every run. main only creates and joins the threads.', code: String.raw`#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

#define THREADS 4
#define ROUNDS 20000
static atomic_flag spin = ATOMIC_FLAG_INIT;   // clear = free, set = taken
static long total = 0;                        // touched only while holding spin

static void spin_lock(void) {
    while (atomic_flag_test_and_set(&spin))   // set the flag, get its OLD value: one step
        ;                                     // it was already set: someone holds it, retry
}

static void spin_unlock(void) { atomic_flag_clear(&spin); }

static void *worker(void *arg) {
    (void)arg;
    for (int i = 0; i < ROUNDS; i++) {
        spin_lock();
        total += 2;                           // critical section
        spin_unlock();
    }
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    for (int i = 0; i < THREADS; i++) pthread_create(&t[i], NULL, worker, NULL);
    for (int i = 0; i < THREADS; i++) pthread_join(t[i], NULL);
    printf("total = %ld (expected %d)\n", total, 2 * THREADS * ROUNDS);
    return 0;
}
` },
    internals: [
      '**Compile.** On x86-64, gcc 13.3 at -O2 compiles spin_lock to a loop around `xchg al, BYTE PTR spin[rip]`. It swaps 1 into the flag byte and gets the old byte back.',
      '**Execute.** An xchg with memory is always atomic on x86: it has an implicit lock prefix. The core holds the cache line exclusively until the instruction completes, so no other core can slip in between the read and the write.',
      '**Schedule.** If the scheduler preempts the holder while it holds the lock, every waiter spins uselessly until it runs again, possibly for a whole time slice. That is why the Linux kernel disables preemption while it holds a spinlock, and why user space rarely uses pure spinlocks. On a machine with one CPU a spinning thread only wastes its time slice, because the holder cannot run at the same time.',
      '**Refine (optional).** A better spinlock first spins on a plain atomic load and tries test-and-set only when the lock looks free ("test and test-and-set"), so waiting cores do not keep stealing the cache line. On x86 it also puts a `pause` instruction in the loop. The lock needs only acquire ordering when taken and release ordering when cleared (`atomic_flag_test_and_set_explicit(&spin, memory_order_acquire)`). The plain functions used here are sequentially consistent: stronger, and also correct. POSIX also offers `pthread_spin_lock`.',
    ],
    experiments: [
      'Example 1: the flag is clear. Thread A calls test_and_set: it gets false and the flag is now set, so A holds the lock. Thread B calls it next and gets true (already set). B loops and calls it again, until A clears the flag.',
      'Example 2: A and B call test_and_set at the same moment on two cores. The hardware orders the two atomic instructions, so exactly one of them sees false. They cannot both see false, so they cannot both enter.',
      'Example 3: a thread that calls spin_lock twice without spin_unlock in between spins forever. Its second test_and_set always returns true, and the only thread that could clear the flag is itself.',
    ],
    debug: {
      brief: 'A hand-made lock uses an atomic_int: `while (atomic_load(&locked) == 1) ; atomic_store(&locked, 1);` to lock and `atomic_store(&locked, 0);` to unlock. Four threads each do total++ 20000 times inside it. The total should be 80000; run three times here (gcc 13.3, x86-64 Ubuntu) it was 56262, 55468 and 54167.',
      hint: 'Between "it looks free" and "I take it", can another thread do the same?',
      rootCause: 'The lock checks and sets in two separate atomic steps. Two threads can both load 0, both store 1, and both enter the critical section, so increments of total are lost (and the unprotected total++ is a data race, undefined behaviour). Each step is atomic, but the pair is not.',
      fix: 'Take the lock with one atomic read-modify-write: `while (atomic_flag_test_and_set(&spin)) ;` as in the program, or `while (atomic_exchange(&locked, 1) == 1) ;`, or use a pthread mutex.',
    },
    quiz: [
      { q: 'What does atomic_flag_test_and_set(&f) return?', options: ['The value the flag had before the call', 'Always true', 'The new value of the flag', 'Whether the call blocked'], answer: 0, explain: 'It sets the flag and returns its old value in one step. false means "it was free, and now you hold it".' },
      { q: 'When is a spinlock a reasonable choice over a mutex?', options: ['When the critical section is very short and the code must not sleep, as in kernel interrupt handlers', 'When the critical section is long', 'Always, because it is faster', 'When the machine has only one CPU'], answer: 0, explain: 'Spinning wastes CPU time; it pays off only for tiny critical sections or where sleeping is impossible.' },
      { q: 'Four threads each add 2 to total 1000 times, always inside the spinlock of the program. What is printed after all are joined?', options: ['8000', 'Some number below 8000', '4000', 'It changes from run to run'], answer: 0, explain: 'The spinlock lets one thread at a time into the critical section, so 4 × 1000 × 2 = 8000.' },
      { q: 'Which x86-64 instruction does gcc 13 at -O2 use for atomic_flag_test_and_set in the program?', options: ['xchg', 'mov', 'add', 'jmp'], answer: 0, explain: 'xchg swaps a register with memory atomically; the old byte tells whether the lock was free.' },
    ],
    practical: { task: 'Change THREADS to 2 and run. What does the program print?', accept: ['total = 80000 (expected 80000)', 'total = 80000', '80000'], hint: 'THREADS × ROUNDS × 2.', explain: '2 × 20000 × 2 = 80000; the spinlock still loses no update.' },
  }),

  L({
    id: 'm9-atomics.2', title: 'Atomic operation',
    summary: 'C11 atomic operations such as atomic_fetch_add and compare-and-swap make a read-modify-write one indivisible step, without a lock.',
    prerequisites: ['m9-atomics.1'],
    intro: [
      '`count++` looks like one operation, but the CPU does it in three: **load** the value into a register, **add** 1, **store** it back. Such a **read-modify-write** (RMW) can lose updates when two threads interleave. The spinlock of the last part fixes that by letting one thread in at a time. For a single variable there is a lighter way: make the read-modify-write itself atomic.',
      '`<stdatomic.h>` has atomic types such as `atomic_int` and `atomic_long`, with operations `atomic_load`, `atomic_store` and **atomic_fetch_add**. `atomic_fetch_add(&v, n)` adds n and returns the old value in one indivisible step. No other thread can see or change v in the middle. These operations are usually **lock-free**: done with atomic instructions, not a hidden lock.',
      '**Compare-and-swap** (CAS) is the most general one: "if v still holds the value I expect, store my new value; otherwise tell me what it holds now". `atomic_compare_exchange_strong(&v, &expected, desired)` returns true if it stored desired. If not, it writes v\'s current value into expected, so the caller can retry with fresh data. The program shows one success and one failure.',
      'Plain variables get no such protection. Two threads touching the same non-atomic object without synchronization, at least one writing, is a **data race**, and in C11 **a data race is undefined behaviour**.',
    ],
    terms: [
      { term: 'Read-modify-write (RMW)', meaning: 'Read a value, compute, write it back. Not atomic unless done with an atomic operation.' },
      { term: 'atomic_fetch_add', meaning: 'Atomically adds to a variable and returns the old value.' },
      { term: 'Compare-and-swap (CAS)', meaning: 'Atomically: if *p == expected then *p = desired. Reports success, or the current value.' },
      { term: 'Lock-free', meaning: 'Done with atomic instructions, not a hidden lock. atomic_is_lock_free tells you.' },
      { term: 'Data race', meaning: 'Two threads access the same non-atomic object, at least one writes, without synchronization. Undefined behaviour in C11.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'atomic', only: ['race', 'atomic', 'mutex'] }, caption: 'Compare three versions of "count++ in two threads": plain load/add/store (try to lose an update), the mutex version, and atomic_fetch_add, a single step that no schedule can split.' },
    program: { realOnly: true, note: 'Runs for real. Four threads each call atomic_fetch_add 100000 times on one atomic_long: the total is exactly 400000 on every run, with no lock. The second half runs in main only and shows compare-and-swap succeeding once and then failing, with expected updated to the value it found.', code: String.raw`#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

#define THREADS 4
#define ROUNDS 100000
static atomic_long hits = 0;

static void *worker(void *arg) {
    (void)arg;
    for (int i = 0; i < ROUNDS; i++)
        atomic_fetch_add(&hits, 1);           // one indivisible "hits = hits + 1"
    return NULL;
}

int main(void) {
    pthread_t t[THREADS];
    for (int i = 0; i < THREADS; i++) pthread_create(&t[i], NULL, worker, NULL);
    for (int i = 0; i < THREADS; i++) pthread_join(t[i], NULL);
    printf("hits = %ld (expected %d)\n", atomic_load(&hits), THREADS * ROUNDS);

    atomic_int state = 0;                     // compare-and-swap: store only if unchanged
    int expected = 0;
    _Bool ok = atomic_compare_exchange_strong(&state, &expected, 1);
    printf("CAS 0 -> 1: %s, state = %d\n", ok ? "succeeded" : "failed", atomic_load(&state));
    expected = 0;
    ok = atomic_compare_exchange_strong(&state, &expected, 2);
    printf("CAS 0 -> 2: %s, state = %d, expected is now %d\n",
           ok ? "succeeded" : "failed", atomic_load(&state), expected);
    return 0;
}
` },
    internals: [
      '**Compile.** On x86-64, gcc 13.3 at -O2 compiles `atomic_fetch_add(&hits, 1)` to `lock add QWORD PTR hits[rip], 1` when the old value is not used, and to `lock xadd` when it is. CAS becomes `lock cmpxchg`.',
      '**Execute.** The `lock` prefix makes the core hold the cache line exclusively until the instruction completes. ARM64 uses load-exclusive/store-exclusive pairs or, on newer cores, single atomic instructions (LSE).',
      '**Language rule.** C11 says a **data race** is **undefined behaviour**, not just "a wrong number": the compiler may keep values in registers or merge accesses. Atomics and locks are the portable ways to share changing data between threads. `volatile` is not one of them.',
      '**Cost and limits (optional).** Heavily shared atomics are slow, because the cache line moves from core to core on every operation. Atomics cover one variable; to update two fields together you need a lock or a more elaborate lock-free design. Each operation also has an `_explicit` form that takes a memory order. The plain forms used here are `memory_order_seq_cst`, the strongest.',
    ],
    experiments: [
      'Example 1: `atomic_long v = 5; long old = atomic_fetch_add(&v, 3);` leaves v at 8 and old at 5. The function returns the value from before the addition.',
      'Example 2: `atomic_int v = 3; int exp = 4; atomic_compare_exchange_strong(&v, &exp, 5)` returns false. v is 3, not 4, so nothing is stored, and exp is overwritten with 3, the value actually found.',
      'Example 3: a CAS loop that doubles v: `int old = atomic_load(&v); while (!atomic_compare_exchange_strong(&v, &old, old * 2)) ;`. Each failure refreshes old with v\'s current value, so the next try computes from fresh data.',
    ],
    debug: {
      brief: 'In the program someone replaces `atomic_fetch_add(&hits, 1);` with `hits = hits + 1;` "because hits is atomic anyway". It still compiles without a warning, but run three times here (gcc 13.3, x86-64 Ubuntu) it printed hits = 126451, 197667 and 148663 instead of 400000.',
      hint: 'How many atomic operations does `hits = hits + 1` make: one, or two?',
      rootCause: 'On an atomic variable, `hits = hits + 1` is an atomic load followed by a separate atomic store. Each is atomic, but another thread can store between them, and that update is then overwritten. gcc 13.3 -O2 makes it a `mov` (load), an `add` and an `xchg` (store): three instructions, not one locked instruction. (Compound assignment `hits += 1` and `hits++` on an atomic are atomic read-modify-writes; only the spelled-out form is two steps.)',
      fix: 'Use one read-modify-write: `atomic_fetch_add(&hits, 1);` (or `hits++;` / `hits += 1;`, which C11 defines as atomic for atomic types).',
    },
    quiz: [
      { q: '`atomic_compare_exchange_strong(&v, &exp, 5)` is called with v = 3 and exp = 4. What happens?', options: ['v stays 3, exp becomes 3, and it returns false', 'v becomes 5', 'v becomes 4', 'The call blocks until v == 4'], answer: 0, explain: 'The comparison fails, so nothing is stored; the current value is written into exp so the caller can retry.' },
      { q: 'v is an atomic_long holding 10. What does `atomic_fetch_add(&v, 5)` return?', options: ['10', '15', '5', '0'], answer: 0, explain: 'fetch_add returns the old value, 10; v becomes 15.' },
      { q: 'Two threads each run `count++` once on a plain `int count = 0`, with no lock, and main prints count after joining both. What does C guarantee about the output?', options: ['Nothing: it is a data race, which is undefined behaviour', 'It prints 2', 'It prints 1', 'It prints 1 or 2, chosen at random'], answer: 0, explain: 'Unsynchronized access to a non-atomic object, with a write, is a data race. In practice x86-64 shows 1 or 2, but the language promises nothing.' },
      { q: 'Which instruction does gcc 13 at -O2 on x86-64 use for `atomic_fetch_add(&hits, 1)` when the result is not used?', options: ['lock add', 'add', 'mov', 'xchg'], answer: 0, explain: 'A plain add is not atomic across cores; the lock prefix makes the whole read-modify-write indivisible.' },
    ],
    practical: { task: 'Which C11 function atomically adds a value to an atomic variable and returns the old value?', accept: ['atomic_fetch_add', 'atomic_fetch_add()', 'atomic_fetch_add_explicit'], hint: 'Fetch first, then add.', explain: 'atomic_fetch_add(&v, n) returns the value before the addition.' },
  }),
];
