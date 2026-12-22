import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'advanced', ...l, module: 6, status: 'ready' });

// m6-stdatomic split into two one-idea lessons: atomic objects and their operations, then lock-free status.
export const parts: Lesson[] = [
  L({
    id: 'm6-stdatomic.1', title: 'Atomic objects and read-modify-write',
    summary: 'Operations on an atomic object are indivisible. atomic_fetch_add and compare-and-exchange update shared counters without losing updates.',
    prerequisites: ['m3-functions', 'm3-ub'],
    intro: [
      'When two threads update one variable, `counter++` is not one step. The CPU **reads** the value, **adds** 1 in a register and **writes** it back: a **read-modify-write (RMW)**. If the other thread writes in between, one increment is lost. Worse, in C this is a **data race**, and a data race on a non-atomic object is **undefined behaviour**, not merely a wrong count.',
      '`<stdatomic.h>` (C11) provides **atomic types**. Every **atomic operation** on them is **indivisible**: other threads see it done or not started, never half-done. Think of a turnstile that lets one person through at a time. `atomic_int counter;` declares one; **_Atomic / atomic_int** are two spellings of the same thing (`_Atomic int counter;`).',
      '`atomic_fetch_add(&counter, 1)` does the whole read-add-write as one operation and returns the **old** value. `atomic_load` and `atomic_store` read and write. `++` and `+=` on an atomic object are atomic RMWs too. The program starts its two threads with <threads.h>, C11\'s own thread API.',
      '**Compare-and-exchange (CAS)** is the most general operation. `atomic_compare_exchange_strong(&x, &expected, desired)` stores `desired` only if x still equals `expected`, and returns true. If x had changed, it returns false and copies x\'s current value into `expected`, so you can retry. Each operation also has a **memory order**. The default, `memory_order_seq_cst`, is the strongest and the easiest to reason about, and it is all this lesson uses.',
    ],
    terms: [
      { term: 'Atomic operation', meaning: 'An operation that other threads see either completely done or not started, never half-done.' },
      { term: 'Data race', meaning: 'Two threads access the same non-atomic object, at least one writes, and nothing orders the accesses. Undefined behaviour in C11 and later.' },
      { term: 'Read-modify-write (RMW)', meaning: 'Read a value, compute a new one, write it back, as fetch_add or CAS do. Atomic only if done as one operation.' },
      { term: '_Atomic / atomic_int', meaning: 'The type qualifier/specifier for atomic objects; atomic_int is a typedef for _Atomic int.' },
      { term: 'Compare-and-exchange (CAS)', meaning: 'Atomically: if obj == expected, store desired and return true; else load obj into expected and return false. The weak form may fail spuriously.' },
      { term: '<threads.h>', meaning: 'C11 threads: thrd_create starts a function in a new thread, thrd_join waits for it. In glibc since 2.28; since 2.34 no -pthread flag is needed to link.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdatomic.h>
#include <threads.h>
atomic_int hits = 0;                 // _Atomic int: every operation on it is atomic

int worker(void *arg) {
    (void)arg;
    for (int i = 0; i < 100000; i++)
        atomic_fetch_add(&hits, 1);  // one indivisible read-modify-write
    return 0;
}

int main(void) {
    atomic_int x = 5;
    int old = atomic_fetch_add(&x, 3);           // returns the OLD value
    printf("fetch_add: old=%d new=%d\\n", old, atomic_load(&x));
    int expected = 8;
    _Bool ok = atomic_compare_exchange_strong(&x, &expected, 100);
    printf("CAS(expect 8 -> 100): %s, x=%d\\n", ok ? "succeeded" : "failed", atomic_load(&x));
    thrd_t t1, t2;
    thrd_create(&t1, worker, NULL); thrd_create(&t2, worker, NULL);
    thrd_join(t1, NULL); thrd_join(t2, NULL);
    printf("hits = %d (expected 200000)\\n", atomic_load(&hits));
    return 0;
}
`, note: 'Runs for real with two C11 threads (the simulator has neither atomics nor threads). The first two lines are a single-threaded tour: fetch_add returns the old value 5, and the CAS succeeds because x is 8. Then step over thrd_create/thrd_join: the workers run 100 000 increments each in the background, and hits is exactly 200000 on every run because each increment is one atomic operation.' },
    internals: [
      '**Instruction.** On x86-64 the atomic RMWs map to single instructions with a `lock` prefix, which makes the CPU hold the cache line exclusively for the whole operation. In the program of the m6-stdatomic overview, compiled by gcc 13.3 at -O0: `atomic_fetch_add(&hits, 1)` with its result unused became `lock add`; a fetch_add whose old value is used became `lock xadd`; compare-exchange became `lock cmpxchg`. A plain atomic_load is an ordinary `mov`, and a seq_cst atomic_store is an `xchg`.',
      '**One operation at a time.** Atomicity is per operation. `v = atomic_load(&c); atomic_store(&c, v + 1);` is two atomic operations with a gap between them. Another thread can increment c inside that gap; both threads then store the same v + 1 and one increment is lost. That is no data race (no undefined behaviour), just a logic race. Use one RMW operation (fetch_add, a CAS loop) for read-modify-write.',
      '**Retry.** CAS writes back to `expected` on failure, which keeps a retry loop short: `int old = atomic_load(&x); while (!atomic_compare_exchange_weak(&x, &old, old * 2)) { }` recomputes from the fresh old value on each failure. The weak form may fail even when the values are equal (on load-linked/store-conditional machines such as ARM), which is fine inside a loop and can be cheaper. Details (optional): atomics are an optional C11 feature; an implementation without them defines `__STDC_NO_ATOMICS__`. GCC on Linux supports them.',
    ],
    experiments: [
      'Example 1: `atomic_int x = 5; int old = atomic_fetch_add(&x, 3);` gives old = 5 and x = 8. fetch_add returns the value from before the addition.',
      'Example 2: with x = 100 and `int expected = 8;`, `atomic_compare_exchange_strong(&x, &expected, 7)` returns false. x stays 100, and expected becomes 100, ready for a retry.',
      'Example 3: replace `atomic_fetch_add(&hits, 1);` with `hits++;`. The result is still 200000: ++ on an _Atomic object is one atomic RMW. Make hits a plain `int` and the same hits++ is a data race; the result is usually below 200000 and different on each run.',
      'Write a CAS loop that atomically doubles x: load old, then `while (!atomic_compare_exchange_weak(&x, &old, old * 2)) { }`. Print x before and after.',
    ],
    debug: {
      brief: 'Two threads each run this loop 100 000 times on `atomic_int counter`: `int v = atomic_load(&counter); atomic_store(&counter, v + 1);`. Every access is atomic, yet the final value is usually below 200000 and different on each run (the m6-stdatomic overview measured 107843, 142574 and 162666 on a 24-CPU machine).',
      hint: 'Count the atomic operations per increment. What can another thread do between them?',
      rootCause: 'Each increment is an atomic load followed by an atomic store: two indivisible operations, not one. Between them the other thread can load the same old value; both then store old + 1, and one increment disappears. On one CPU a thread switch rarely lands in that small gap, which is why the bug hides in light testing.',
      fix: 'Use a single read-modify-write: `atomic_fetch_add(&counter, 1);` (or `counter++` on the atomic_int). For updates that cannot be expressed as one built-in operation, use a compare-exchange loop or a mutex.',
    },
    quiz: [
      { q: 'x is an atomic_int holding 5. What does atomic_fetch_add(&x, 3) return, and what is x afterwards?', options: ['8 and 8', '5 and 8', '3 and 8', '5 and 5'], answer: 1, explain: 'fetch_add returns the OLD value (5) and atomically stores 5 + 3. The program prints fetch_add: old=5 new=8.' },
      { q: 'x is 100, expected is 8. atomic_compare_exchange_strong(&x, &expected, 7) returns false. What are x and expected now?', options: ['x = 7, expected = 8', 'x = 100, expected = 100', 'x = 100, expected = 8', 'x = 7, expected = 100'], answer: 1, explain: 'The comparison failed, so x is unchanged and its current value 100 is written into expected, ready for a retry.' },
      { q: 'Two threads each run plain_int++ 1000 times on a shared non-atomic int. What does C say about the result?', options: ['It is exactly 2000', 'It is between 1000 and 2000', 'The behaviour is undefined (a data race)', 'It is 1000'], answer: 2, explain: 'Unsynchronized concurrent accesses with a write to a non-atomic object are a data race: undefined behaviour. In practice you usually see lost updates, but the standard promises nothing.' },
      { q: 'Which instruction did gcc 13.3 generate on x86-64 for atomic_fetch_add when the old value is used?', options: ['mov', 'lock xadd', 'add', 'mfence'], answer: 1, explain: 'lock xadd exchanges and adds atomically, leaving the old value in the register. When the result is unused gcc emits lock add instead.' },
    ],
    practical: { task: 'Change atomic_fetch_add(&x, 3) to atomic_fetch_add(&x, 10) and run. What does the first line print?', accept: ['fetch_add: old=5 new=15', 'old=5 new=15', 'fetch_add:old=5 new=15'], hint: 'fetch_add returns the value before the addition.', explain: 'old is still 5, and x becomes 5 + 10 = 15. (The CAS on the next line now fails, because x is no longer 8.)' },
  }),

  L({
    id: 'm6-stdatomic.2', title: 'Lock-free status and atomic_flag',
    summary: 'A lock-free atomic uses CPU instructions instead of a hidden lock. The LOCK_FREE macros and atomic_is_lock_free report it, and atomic_flag is always lock-free.',
    prerequisites: ['m6-stdatomic.1'],
    intro: [
      'The standard does not require atomic types to be built from special instructions. An implementation may make an atomic object **lock-free**, done with atomic CPU instructions, or guard it with a hidden lock. On x86-64 with gcc, atomic types up to 8 bytes (char, short, int, long, long long, pointers) are lock-free.',
      'You can ask. The **ATOMIC_xxx_LOCK_FREE** macros (`ATOMIC_INT_LOCK_FREE`, `ATOMIC_LLONG_LOCK_FREE`, `ATOMIC_POINTER_LOCK_FREE` and so on) are **0 = never, 1 = sometimes, 2 = always** lock-free. The function atomic_is_lock_free(&obj) answers for one object at run time. Lock-free matters where a lock is not allowed. A signal handler, for example, may use a lock-free atomic object (m6-time-signal.3 allowed only volatile sig_atomic_t or such objects).',
      '**atomic_flag** is the simplest atomic type, and the only one the standard guarantees to be lock-free. It has two operations: `atomic_flag_test_and_set(&f)` sets the flag and returns its **old** value, and `atomic_flag_clear(&f)` clears it. That is enough for a **spinlock**: keep calling test_and_set until it returns false, meaning you were the one who set it. Clear the flag to release.',
    ],
    terms: [
      { term: 'Lock-free', meaning: 'Implemented with atomic CPU instructions rather than a hidden lock.' },
      { term: 'ATOMIC_xxx_LOCK_FREE', meaning: 'Macros from <stdatomic.h>: 0 = never lock-free, 1 = sometimes, 2 = always.' },
      { term: 'atomic_is_lock_free', meaning: 'Returns true if the given atomic object is lock-free.' },
      { term: 'atomic_flag', meaning: 'A boolean atomic type with test_and_set and clear; always lock-free. Initialize it with ATOMIC_FLAG_INIT.' },
      { term: 'Spinlock', meaning: 'A lock acquired by repeatedly trying an atomic test-and-set until it succeeds.' },
    ],
    program: { realOnly: true, code: `#include <stdio.h>
#include <stdatomic.h>

atomic_flag lock = ATOMIC_FLAG_INIT;   // the one type guaranteed lock-free

int main(void) {
    atomic_int i = 0;
    atomic_llong ll = 0;
    printf("ATOMIC_INT_LOCK_FREE = %d, ATOMIC_LLONG_LOCK_FREE = %d\\n",
           ATOMIC_INT_LOCK_FREE, ATOMIC_LLONG_LOCK_FREE);
    printf("atomic_is_lock_free: int %d, long long %d\\n",
           atomic_is_lock_free(&i), atomic_is_lock_free(&ll));

    // A spinlock is built on test_and_set: it sets the flag and returns the OLD value.
    printf("take lock:  test_and_set returned %d\\n", atomic_flag_test_and_set(&lock));
    printf("try again:  test_and_set returned %d (already held)\\n", atomic_flag_test_and_set(&lock));
    atomic_flag_clear(&lock);
    printf("after clear: test_and_set returned %d\\n", atomic_flag_test_and_set(&lock));
    return 0;
}
`, note: 'Runs for real (the simulator has no atomics). On x86-64 with gcc both macros are 2 and both objects report lock-free (1). Then the flag: the first test_and_set returns 0 (it was clear, and we set it), the second returns 1 (already set: a second thread would have to wait), and after atomic_flag_clear it returns 0 again.' },
    internals: [
      '**Small types.** atomic_flag_test_and_set compiles on x86-64 to an `xchg` on a byte. xchg with a memory operand is implicitly locked, so no lock prefix is needed. atomic_flag_clear is a store.',
      '**Large types.** Large atomic types are not lock-free. For an `_Atomic struct { char b[64]; }`, gcc calls functions in libatomic, which guard the object with a hidden lock. Such a program must be linked with -latomic, and atomic_is_lock_free on that object returns 0.',
      '**Waiting.** A spinlock burns CPU while it waits, so it suits only very short critical sections. User-space programs usually prefer a mutex (`mtx_lock` or `pthread_mutex_lock`), which puts a waiting thread to sleep in the kernel. Kernels use spinlocks where sleeping is not allowed, such as interrupt handlers.',
    ],
    experiments: [
      'Example 1: on x86-64 with gcc, `ATOMIC_INT_LOCK_FREE` is 2: every atomic_int is always lock-free, and `atomic_is_lock_free(&i)` returns 1 (true).',
      'Example 2: with `atomic_flag f = ATOMIC_FLAG_INIT;`, test_and_set returns 0, then 1. After `atomic_flag_clear(&f)` it returns 0 again. The return value says whether the flag was already set.',
      'Example 3: a spinlock: `while (atomic_flag_test_and_set(&lock)) { }` then `guarded++;` then `atomic_flag_clear(&lock);`. With two threads each doing this 100 000 times, guarded (a plain long) ends at exactly 200000: only one thread at a time is between test_and_set and clear.',
      'Add `struct big { char b[64]; }; _Atomic struct big g;` and print atomic_is_lock_free(&g). Without -latomic the link fails ("undefined reference to __atomic_is_lock_free"); with it, the program prints 0.',
    ],
    debug: {
      brief: 'Two threads protect a shared counter with a home-made lock: `bool locked = false;` and, around each update, `while (locked) { } locked = true; count++; locked = false;`. The final count is sometimes wrong.',
      hint: 'Can both threads see locked == false before either of them sets it to true?',
      rootCause: 'Testing locked and setting it are two separate steps. Both threads can read false, both leave the loop and both set locked = true, so both are inside at once. Worse, locked and count are plain objects shared without synchronization: a data race, which is undefined behaviour.',
      fix: 'Use `atomic_flag lock = ATOMIC_FLAG_INIT;` with `while (atomic_flag_test_and_set(&lock)) { }` to acquire and `atomic_flag_clear(&lock);` to release: test-and-set checks and sets in one indivisible operation. Or use a mutex.',
    },
    quiz: [
      { q: 'What does ATOMIC_INT_LOCK_FREE == 2 mean?', options: ['atomic_int is always lock-free', 'atomic_int is lock-free for 2 threads at most', 'atomic_int needs 2 locks', 'atomic_int is sometimes lock-free'], answer: 0, explain: '0 means never, 1 sometimes, 2 always. On x86-64 with gcc the program prints 2.' },
      { q: 'Which atomic type does the C standard guarantee to be lock-free?', options: ['atomic_flag', 'atomic_int', 'atomic_llong', 'Every _Atomic type'], answer: 0, explain: 'Only atomic_flag is guaranteed. The others are lock-free on x86-64 with gcc, but that is a property of the platform.' },
      { q: 'A cleared atomic_flag f. What do two calls of atomic_flag_test_and_set(&f) return, in order?', options: ['0, then 1', '1, then 1', '1, then 0', '0, then 0'], answer: 0, explain: 'test_and_set returns the old value: the first call finds it clear (0) and sets it; the second finds it set (1).' },
      { q: 'Why is a spinlock a poor choice for a long critical section in a user program?', options: ['Waiting threads keep using the CPU while they spin', 'Spinlocks are not atomic', 'atomic_flag cannot be cleared', 'Spinlocks only work in signal handlers'], answer: 0, explain: 'A spinning thread loops on test_and_set and burns CPU time. A mutex puts the waiting thread to sleep until the lock is free.' },
    ],
    practical: { task: 'What value does the program print for ATOMIC_INT_LOCK_FREE on x86-64 with gcc?', accept: ['2'], hint: 'Look at the first line.', explain: '2 means "always lock-free": every atomic_int on this platform uses atomic CPU instructions.' },
  }),
];
