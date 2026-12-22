import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-races split into 2 parts: race, deadlock. A real race or deadlock can never be a program's output (it is
// not reproducible), so part 1 replays the two interleavings step by step in one thread (simulated), and part 2
// forces the deadlock situation with a barrier and detects it with trylock (real). The real race and the real
// hang are in the debug exercises; the ThreadSanitizer and gdb transcripts were captured with gcc 13.3 / gdb 15.1
// on x86-64 Ubuntu (glibc 2.39).
export const parts: Lesson[] = [
  L({
    id: 'm9-races.1', title: 'Race',
    summary: 'A race condition is a bug whose result depends on how the steps of concurrent threads happen to interleave.',
    prerequisites: ['m9-sync', 'm9-atomics'],
    intro: [
      'A **race condition** is a bug where the result depends on timing: which thread runs first, or how their steps interleave. One such order of steps is an **interleaving**. The textbook case is the **lost update**. Two threads run `count++`, which is three steps: load into a register, add 1, store back. If both load the same old value, both store old + 1, and one increment disappears.',
      'Other races have the same shape. In **check-then-act**, you test that a file does not exist and then create it, while another process creates it in between. **Any read-modify-write of shared state without a lock or an atomic operation is a race.**',
      'Races are nasty because the program usually works. The bad interleaving may happen once in a million runs, only under load, or only on another machine. So running a program and looking at its output never shows a race. Tools such as **ThreadSanitizer (TSan)** watch the accesses instead. The program below replays both interleavings by hand, one step at a time, so you can see exactly where the update is lost.',
    ],
    terms: [
      { term: 'Race condition', meaning: 'A bug whose outcome depends on the relative timing of concurrent threads or processes.' },
      { term: 'Interleaving', meaning: 'One possible order in which the steps of several threads are executed.' },
      { term: 'Lost update', meaning: 'Two read-modify-writes overlap and one result overwrites the other.' },
      { term: 'Check-then-act', meaning: 'Testing a condition and acting on it in two steps, while someone else can change it in between.' },
      { term: 'ThreadSanitizer (TSan)', meaning: 'Compiler instrumentation (gcc -fsanitize=thread) that reports data races as they happen at run time.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'race', only: ['race', 'mutex'] }, caption: 'You are the scheduler. Run the race with the schedule "1 1 1 2 2 2" and then "1 2 1 2 1 2": the same code gives count = 2 and then count = 1. Then switch to the mutex version and try to lose an update.' },
    program: { note: 'This program has no threads: main plays both of them, one step at a time, with r1 and r2 standing for each thread\'s register. Step it and watch count. In the first order each thread finishes all three steps before the other starts, and count reaches 2. In the second order both threads load 0 before either stores, so both store 1 and thread 1\'s update is lost. A real scheduler can choose either order, at any time.', code: String.raw`#include <stdio.h>

// Two threads each run count++ once. count++ is three steps: load count into a
// register, add 1 to the register, store the register back into count.
// main plays both threads here, one step at a time, in two different orders.
int main(void) {
    int count = 0;
    int r1, r2;                         // thread 1's and thread 2's register

    r1 = count; r1 = r1 + 1; count = r1;    // order 1: T1 does all three steps,
    r2 = count; r2 = r2 + 1; count = r2;    // then T2 does all three
    printf("one after the other: count = %d\n", count);

    count = 0;
    r1 = count;                         // order 2: T1 loads 0
    r2 = count;                         //          T2 loads 0
    r1 = r1 + 1;                        //          T1 computes 1
    r2 = r2 + 1;                        //          T2 computes 1
    count = r1;                         //          T1 stores 1
    count = r2;                         //          T2 stores 1: T1's update is lost
    printf("interleaved:         count = %d\n", count);
    return 0;
}
` },
    internals: [
      '**Timing.** Why races are rare: a time slice lasts milliseconds, and the gap between a load and its store is a few nanoseconds. On one core, losing an update needs a preemption exactly inside that gap. On several cores both threads really run at the same moment, and the gap is hit far more often. Adding printf to find a race often changes the timing enough to hide it (a "Heisenbug").',
      '**Language rule.** In C, unsynchronized access to a non-atomic object where at least one access writes is a **data race**. A data race is undefined behaviour: the compiler may assume it never happens.',
      '**Logic races.** Higher-level races such as check-then-act on files are not undefined behaviour but logic errors. The fix is an operation the kernel does atomically, such as `open(path, O_CREAT | O_EXCL, 0600)`, which fails with EEXIST if the file already exists.',
      '**Detect.** ThreadSanitizer finds data races at run time even when the output looks right. Compiled with `gcc -g -fsanitize=thread` (gcc 13.3, x86-64 Ubuntu, Linux 7.0), the debug program printed the correct count = 200000 in that run, yet TSan reported (addresses and build ids shortened): `WARNING: ThreadSanitizer: data race` / `Read of size 8 at 0x… by thread T2: #0 add race.c:9` / `Previous write of size 8 at 0x… by thread T1: #0 add race.c:9` / `Location is global \'count\' of size 8` / `SUMMARY: ThreadSanitizer: data race race.c:9 in add`, and the program exited with status 66.',
    ],
    experiments: [
      'Example 1: order "T1 load, T1 add, T1 store, T2 load, T2 add, T2 store". T2 loads the 1 that T1 stored, so count ends at 2. Nothing is lost when the steps do not overlap.',
      'Example 2: order "T1 load, T2 load, T2 add, T2 store, T1 add, T1 store". T1 loaded 0 before T2 stored, so T1 stores 1 over T2\'s 1. count ends at 1 again, this time with T2\'s update lost.',
      'Example 3: check-then-act with files. Process A checks that lock.txt does not exist, then process B checks the same, then both create it, and both believe they own it. `open("lock.txt", O_CREAT | O_EXCL | O_WRONLY, 0600)` does the check and the create as one step in the kernel: exactly one of them succeeds.',
    ],
    debug: {
      brief: 'Two threads each run `for (int i = 0; i < 100000; i++) count++;` on a global `long count = 0` with no lock; main joins both and prints count. Run three times here (gcc 13.3, x86-64 Ubuntu) it printed three different numbers, for example 119467, instead of 200000. On a busy or single-CPU machine a run can also come out exactly right, which is what makes races dangerous.',
      hint: 'count++ is three steps. What happens if both threads load the same value?',
      rootCause: 'count++ compiles to load, add, store. When both threads load the same old value, both store old + 1, and one increment is lost. Formally the unsynchronized access is a data race, undefined behaviour in C11; in practice on x86-64 the visible effect is lost updates. Compiling with -fsanitize=thread reports the race on the count++ line even in runs whose result happens to be right.',
      fix: 'Protect the increment with a mutex, or make count an `atomic_long` and use `atomic_fetch_add(&count, 1)`. Faster still: let each thread count in a local variable and add it to the shared total once, under the mutex, at the end.',
    },
    quiz: [
      { q: 'In the program\'s second order, why does count end at 1?', options: ['Both threads loaded 0 before either stored, so both stored 1', 'The second store was skipped', 'count++ is a single instruction', 'Thread 2 never ran'], answer: 0, explain: 'Each thread added 1 to the old value it loaded. Both loaded 0, so the second store wrote 1 over the first.' },
      { q: 'A race in a test fails once in 10 000 runs. A developer adds printf calls and it never fails again. What is the most likely explanation?', options: ['printf changed the timing (and takes a lock inside stdio), hiding the race', 'printf fixed the bug', 'The compiler optimized the race away', 'The test is wrong'], answer: 0, explain: 'A Heisenbug: observing changes the timing. The race is still there; use ThreadSanitizer instead.' },
      { q: 'Which of these is a check-then-act race?', options: ['Testing that a file does not exist, then creating it with a separate call', 'Calling open with O_CREAT | O_EXCL', 'Incrementing a variable inside a mutex', 'Reading a local variable'], answer: 0, explain: 'Another process can create the file between the test and the create. O_EXCL makes both one step.' },
      { q: 'What does C11 say about two threads doing count++ on a plain int without synchronization?', options: ['It is a data race: undefined behaviour', 'The result is always 2', 'The result is always 1 or 2', 'It is implementation-defined'], answer: 0, explain: 'In practice x86-64 shows lost updates, but the language promises nothing for a data race.' },
    ],
    practical: { task: 'Which gcc option builds a program with ThreadSanitizer?', accept: ['-fsanitize=thread', 'fsanitize=thread'], hint: 'The same -fsanitize= family as AddressSanitizer.', explain: 'gcc -g -fsanitize=thread adds instrumentation that reports data races at run time, with stack traces for both accesses.' },
  }),

  L({
    id: 'm9-races.2', title: 'Deadlock',
    summary: 'A deadlock is a set of threads each waiting for a lock another of them holds. Taking locks in one global order makes it impossible.',
    prerequisites: ['m9-races.1'],
    intro: [
      'A **deadlock** is the opposite failure to a race: threads wait for each other forever. The classic case uses two locks. Thread 1 holds A and waits for B; thread 2 holds B and waits for A. Picture two cars nose to nose on a one-lane bridge. Neither can continue, and nothing will ever change. The program does not crash; it just stops, using no CPU, so a deadlock looks like a hang.',
      'A deadlock needs four conditions at once, the **Coffman conditions** (1971): **mutual exclusion** (a lock has one owner), **hold and wait** (a thread holds one lock while waiting for another), **no preemption** (nobody can take a lock away) and **circular wait** (a cycle of threads, each waiting for the next). Break any one and deadlock is impossible. **Lock ordering** breaks circular wait, and it is the practical rule: **always take locks in one global order**, for example A before B everywhere.',
      'Like a race, a deadlock depends on timing. If thread 1 takes both locks before thread 2 starts, everything works. The program forces the bad timing with a **barrier**, a meeting point that releases threads only when all of them have arrived. It asks for the second lock with **pthread_mutex_trylock**, which returns EBUSY instead of waiting, so it shows the deadlock situation and still ends. Backing off and retrying has its own trap, **livelock**: threads that keep giving way to each other in step and never progress.',
    ],
    terms: [
      { term: 'Deadlock', meaning: 'A set of threads each waiting for a resource held by another in the set: none can proceed.' },
      { term: 'Coffman conditions', meaning: 'Mutual exclusion, hold and wait, no preemption, circular wait: all four are needed for deadlock.' },
      { term: 'Lock ordering', meaning: 'All code takes locks in the same global order, which makes circular wait impossible.' },
      { term: 'pthread_mutex_trylock', meaning: 'Takes the mutex if it is free (returns 0); otherwise returns EBUSY at once instead of waiting.' },
      { term: 'Barrier', meaning: 'pthread_barrier_wait blocks until a set number of threads have called it, then releases them all.' },
      { term: 'Livelock', meaning: 'Threads keep reacting to each other (back off, retry, back off) without ever making progress.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'deadlock', only: ['race', 'deadlock', 'order'] }, caption: 'With schedule "1 2 1 2" each thread gets its first lock and then waits for the other: the lab reports the deadlock. Try the other order (one thread first): it works, which is why deadlocks hide in testing. Then switch to "same lock order" and try to find a schedule that deadlocks.' },
    program: { realOnly: true, note: 'Runs for real. main takes A, the other thread takes B, and the barrier makes sure both hold one lock before either asks for the second. Each asks with trylock and finds it busy: that is the circular wait. With pthread_mutex_lock instead of trylock, both would wait forever. The second barrier keeps both locks held until both have asked, so the result is the same on every run.', code: String.raw`#define _GNU_SOURCE
#include <errno.h>
#include <pthread.h>
#include <stdio.h>

static pthread_mutex_t a = PTHREAD_MUTEX_INITIALIZER, b = PTHREAD_MUTEX_INITIALIZER;
static pthread_barrier_t step;                  // both threads meet here before going on
static int other_got_a;

static void *other(void *arg) {
    (void)arg;
    pthread_mutex_lock(&b);                     // this thread takes B first
    pthread_barrier_wait(&step);                // now each thread holds one lock
    other_got_a = pthread_mutex_trylock(&a);    // ask for A, but do not wait
    pthread_barrier_wait(&step);                // nobody lets go until both have asked
    pthread_mutex_unlock(&b);
    return NULL;
}

int main(void) {
    pthread_t t;
    pthread_barrier_init(&step, NULL, 2);
    pthread_mutex_lock(&a);                     // main takes A first
    pthread_create(&t, NULL, other, NULL);
    pthread_barrier_wait(&step);
    int main_got_b = pthread_mutex_trylock(&b); // ask for B, but do not wait
    pthread_barrier_wait(&step);
    pthread_mutex_unlock(&a);
    pthread_join(t, NULL);
    printf("main holds A and finds B busy: %s\n", main_got_b == EBUSY ? "yes" : "no");
    printf("thread holds B and finds A busy: %s\n", other_got_a == EBUSY ? "yes" : "no");
    pthread_barrier_destroy(&step);
    return 0;
}
` },
    internals: [
      '**Diagnose.** To diagnose a hang, run the program under gdb, interrupt it with Ctrl-C and type `thread apply all bt`. For a real A/B deadlock (two threads using pthread_mutex_lock, forced with a barrier), gdb 15.1 on x86-64 Ubuntu (glibc 2.39) showed thread 2 in `___pthread_mutex_lock (mutex=… <b>)` called from `t1 (arg=0x0) at dl.c:11`, thread 3 in `___pthread_mutex_lock (mutex=… <a>)` called from `t2 (arg=0x0) at dl.c:21`, both under `__GI___lll_lock_wait`, and main in `__pthread_clockjoin_ex` called from `main () at dl.c:32`. Two threads each waiting for the lock the other holds is the cycle. (Attaching with `gdb -p PID` instead may be refused when /proc/sys/kernel/yama/ptrace_scope is 1, as it was here.)',
      '**Prevent.** In large code, document a lock hierarchy. When two objects of the same kind must both be locked, order them by a fixed key such as an account number. Never call unknown code (callbacks) while holding a lock, and keep critical sections small.',
      '**Check at run time.** The Linux kernel\'s **lockdep** checks every lock acquisition against the orders seen so far and warns about a possible cycle before it ever deadlocks.',
      '**Other deadlocks (optional).** Deadlocks without two mutexes also exist: locking a default mutex twice in one thread, two processes each waiting to write into a full pipe the other should read, a signal handler that takes a lock the interrupted code already holds. `pthread_mutex_timedlock` gives up with ETIMEDOUT after a deadline. trylock and timedlock let a thread release what it holds and retry, which breaks hold and wait, but two threads that back off and retry in step can livelock.',
    ],
    experiments: [
      'Example 1: thread 1 takes A then B; thread 2 takes B then A. Schedule "T1 locks A, T2 locks B, T1 waits for B, T2 waits for A": a cycle, deadlock. Schedule "T1 locks A, T1 locks B, T1 unlocks both, then T2 runs": no problem. The same code can pass every test and still deadlock in production.',
      'Example 2: both threads take A then B. Whichever gets A first also gets B, because the other thread is waiting for A and holds nothing. No cycle can form, whatever the schedule: lock ordering breaks circular wait.',
      'Example 3: `if (pthread_mutex_trylock(&b) == EBUSY) { pthread_mutex_unlock(&a); /* back off, retry later */ }` gives up A when B is busy. That breaks hold and wait, so the pair cannot deadlock, though two threads backing off and retrying in step could livelock.',
    ],
    debug: {
      brief: 'A bank program has `transfer(from, to)` that does `pthread_mutex_lock(&from->lock); pthread_mutex_lock(&to->lock);`, moves the money and unlocks both. It passed every test. In production one thread ran transfer(&alice, &bob) while another ran transfer(&bob, &alice), and the program hung with 0 % CPU.',
      hint: 'Which lock does each thread take first? Draw who holds what and who waits for what.',
      rootCause: 'The two calls take the same two locks in opposite orders. Thread 1 holds alice and waits for bob; thread 2 holds bob and waits for alice: circular wait, a deadlock. In tests the calls seldom overlap at exactly that moment, so the hang appeared only under real load.',
      fix: 'Lock the two accounts in one global order, for example by account number: `first = from->id < to->id ? from : to; second = the other; lock(first); lock(second);`. Every transfer then takes the lower-numbered account first, so no cycle can form.',
    },
    quiz: [
      { q: 'Thread 1 locks A then B. Thread 2 locks B then A. Which change makes deadlock impossible?', options: ['Make thread 2 also lock A before B', 'Add a sleep before the second lock', 'Use recursive mutexes', 'Run the threads on different cores'], answer: 0, explain: 'With one global order there can be no cycle. A sleep only changes the probability; recursive mutexes do not help with two different locks.' },
      { q: 'Which Coffman condition does lock ordering break?', options: ['Circular wait', 'Mutual exclusion', 'Hold and wait', 'No preemption'], answer: 0, explain: 'If every thread takes locks in the same order, no thread can hold a later lock while waiting for an earlier one, so no cycle can form.' },
      { q: 'What does pthread_mutex_trylock return when the mutex is held by another thread?', options: ['EBUSY, at once', 'It waits until the mutex is free, then returns 0', '-1, and sets errno to EAGAIN', 'ETIMEDOUT after a timeout'], answer: 0, explain: 'trylock never waits. ETIMEDOUT is what pthread_mutex_timedlock returns when its deadline passes.' },
      { q: 'A deadlocked program is checked with top. What does it show for the program?', options: ['About 0 % CPU: the threads are asleep waiting for locks', '100 % CPU on every core', 'The program has exited', 'A segmentation fault'], answer: 0, explain: 'Threads blocked in pthread_mutex_lock sleep in the kernel (futex), so a deadlock looks like a hang, not a busy loop.' },
    ],
    practical: { task: 'Which pthread function tries to lock a mutex but returns an error at once, instead of waiting, if it is already locked?', accept: ['pthread_mutex_trylock', 'pthread_mutex_trylock()'], hint: 'try...', explain: 'pthread_mutex_trylock returns 0 if it got the lock and EBUSY if not, so the caller can back off, release what it holds and retry.' },
  }),
];
