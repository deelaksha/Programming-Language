import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-sync split into 3 parts: mutex, semaphore, condition variable. All programs run for real (threads),
// join before printing, and print only values the synchronisation guarantees.
export const parts: Lesson[] = [
  L({
    id: 'm9-sync.1', title: 'Mutex',
    summary: 'A mutex lets only one thread at a time run the code between pthread_mutex_lock and pthread_mutex_unlock.',
    prerequisites: ['m9-pthreads'],
    intro: [
      'When two threads update the same variable, their steps can interleave. `counter++` is a load, an add and a store; if both threads load the same old value, one increment is lost. Code that touches shared data and must not be run by two threads at once is a **critical section**.',
      'A **mutex** (from "mutual exclusion") is a lock that protects a critical section, like the single key to a one-person room. `pthread_mutex_lock(&m)` takes it. If another thread holds it, the caller **blocks** (sleeps) until it is free; threads wanting the same lock at once are in **contention**. `pthread_mutex_unlock(&m)` releases it. Only the thread that locked a mutex may unlock it.',
      'A global mutex can be set up with **PTHREAD_MUTEX_INITIALIZER**, as in the program. The rule that makes it work: **every shared variable has one mutex that protects it, and every access to that variable, reads included, happens while holding that mutex.**',
    ],
    terms: [
      { term: 'Critical section', meaning: 'Code that accesses shared data and must not be run by two threads at once.' },
      { term: 'Mutex', meaning: 'A lock with an owner: lock blocks while another thread holds it; only the owner unlocks it.' },
      { term: 'PTHREAD_MUTEX_INITIALIZER', meaning: 'Static initializer for a default mutex, unlocked.' },
      { term: 'Contention', meaning: 'Two or more threads wanting the same lock at the same time.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'mutex', only: ['race', 'mutex'] }, caption: 'You are the scheduler: pick which thread runs each step of count++. Without the lock (Race), find a schedule that loses an update. With the mutex, a thread that reaches lock while the other holds it can only wait, so no schedule loses one.' },
    program: { realOnly: true, note: 'Runs for real. Two threads each add 1 a million times to the same counter, always holding the mutex. The total is exactly 2000000 on every run. Under strace -f, contended locks show up as futex(..., FUTEX_WAIT_PRIVATE, ...) and FUTEX_WAKE_PRIVATE calls; an uncontended lock needs no system call.', code: String.raw`#include <pthread.h>
#include <stdio.h>

#define ROUNDS 1000000
static long counter = 0;                          // shared by both threads
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

static void *add(void *arg) {
    (void)arg;
    for (int i = 0; i < ROUNDS; i++) {
        pthread_mutex_lock(&lock);                // blocks while the other thread holds it
        counter++;                                // critical section: one thread at a time
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}

int main(void) {
    pthread_t a, b;
    pthread_create(&a, NULL, add, NULL);
    pthread_create(&b, NULL, add, NULL);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("counter = %ld (expected %d)\n", counter, 2 * ROUNDS);
    return 0;
}
` },
    internals: [
      '**Fast path.** glibc\'s mutex is a 32-bit word in user memory. Locking a free mutex is one atomic compare-and-swap instruction, with no system call.',
      '**Slow path.** Only when the mutex is held does the thread mark it "contended" and call `futex(FUTEX_WAIT)` to sleep in the kernel. Unlocking a contended mutex calls `futex(FUTEX_WAKE)` to wake a waiter. "Futex" means fast user-space mutex.',
      '**Order memory.** Lock and unlock also order memory: everything a thread wrote before unlocking is visible to the next thread that locks the same mutex. That is why the counter needs no other special treatment.',
      '**Types (optional).** Locking a default mutex twice from the same thread is undefined in POSIX; glibc\'s default mutex simply waits forever. A mutex of type `PTHREAD_MUTEX_ERRORCHECK` returns EDEADLK instead, and `PTHREAD_MUTEX_RECURSIVE` lets the owner lock it again (it must then unlock as many times). Hold a lock briefly: printing or slow work inside the critical section makes every other thread wait.',
    ],
    experiments: [
      'Example 1: `pthread_mutex_lock(&lock); counter++; pthread_mutex_unlock(&lock);` in both threads. The three steps of counter++ can no longer interleave, because the second thread cannot get past lock until the first has unlocked. 2 × 1000000 increments give exactly 2000000.',
      'Example 2: only one thread takes the lock; the other does a plain counter++. The mutex then protects nothing: a lock works only if every access to the variable takes it.',
      'Example 3: `int r = -1; pthread_mutex_lock(&m); if (ok) { r = 0; } pthread_mutex_unlock(&m); return r;` has a single exit, so the unlock can never be skipped. A function with several return statements must unlock before each one.',
    ],
    debug: {
      brief: 'A function protects a shared balance: `static int withdraw(int amount) { pthread_mutex_lock(&lock); if (amount > balance) return -1; balance -= amount; pthread_mutex_unlock(&lock); return 0; }`. With balance 100, main calls withdraw(500), which correctly returns -1, and then withdraw(30). The second call never returns: the program hangs, even though there is only one thread.',
      hint: 'Follow every path through withdraw. Does each one that locks also unlock?',
      rootCause: 'The early `return -1` leaves the function with the mutex still locked. The second call tries to lock it again from the same thread. Relocking a default mutex is undefined in POSIX; glibc\'s default mutex simply waits forever, for itself.',
      fix: 'Unlock on every path: `if (amount > balance) { pthread_mutex_unlock(&lock); return -1; }`, or use one exit point. An ERRORCHECK mutex would have turned the hang into an EDEADLK error.',
    },
    quiz: [
      { q: 'Thread A holds a mutex. Thread B calls pthread_mutex_lock on it. What happens to B?', options: ['B blocks until A unlocks', 'B gets an error at once', 'B takes the lock away from A', 'B continues without the lock'], answer: 0, explain: 'lock waits. (pthread_mutex_trylock is the version that returns EBUSY instead of waiting.)' },
      { q: 'Which thread may unlock a default mutex?', options: ['Only the thread that locked it', 'Any thread', 'Only main', 'Only a thread that is blocked on it'], answer: 0, explain: 'A mutex has an owner. Unlocking a mutex you do not hold is an error (undefined for a default mutex).' },
      { q: 'Two threads each do 1000 increments of a shared counter, both inside the same mutex. What is printed after both are joined?', options: ['2000', 'Some number between 1000 and 2000', '1000', 'It changes from run to run'], answer: 0, explain: 'With the mutex no increment can be lost, and join makes the final value visible to main.' },
      { q: 'On glibc, when does pthread_mutex_lock make a system call?', options: ['Only when the mutex is already held and the thread must sleep', 'On every call', 'Never', 'Only on the first call in a program'], answer: 0, explain: 'A free mutex is taken with one atomic instruction in user space; the futex system call is used only to sleep and to wake.' },
    ],
    practical: { task: 'Change ROUNDS to 250000 and run. What does the program print?', accept: ['counter = 500000 (expected 500000)', 'counter = 500000', '500000'], hint: 'Two threads, ROUNDS increments each.', explain: '2 × 250000 = 500000, and the mutex guarantees none is lost.' },
  }),

  L({
    id: 'm9-sync.2', title: 'Semaphore',
    summary: 'A semaphore is a counter that never goes below zero. sem_wait takes one, sleeping while it is 0, and sem_post gives one back.',
    prerequisites: ['m9-sync.1'],
    intro: [
      'A **semaphore** is a counter with two atomic operations, **sem_wait / sem_post**. `sem_wait(&s)` decrements it, but if it is 0 the caller sleeps until it is above 0 again. `sem_post(&s)` increments it and wakes one sleeper if there is one. **sem_init**, as `sem_init(&s, 0, n)`, sets the starting value to n; the 0 in the middle means the semaphore is shared by the threads of one process.',
      'A **counting semaphore** started at N lets at most N threads into a region at a time, like a car park with N places: a pool of N connections, N parking places. The program models a room with 2 places and 5 visitors. Started at 0, a semaphore works as a "something is ready" signal: one thread posts when it has produced an item, another waits for it.',
      'Unlike a mutex, a semaphore has **no owner**: any thread may post, not only the one that waited. And it **remembers**: a post made before anyone waits is kept in the count, so a later sem_wait returns at once.',
    ],
    terms: [
      { term: 'Semaphore', meaning: 'A non-negative counter: sem_wait takes one (sleeping at 0), sem_post gives one back.' },
      { term: 'sem_wait / sem_post', meaning: 'Decrement (waiting while the value is 0) / increment and wake a waiter.' },
      { term: 'sem_init', meaning: 'Sets up an unnamed semaphore with a starting value. sem_destroy cleans it up.' },
      { term: 'Counting semaphore', meaning: 'One started above 1, used to limit how many threads use a resource at once.' },
    ],
    program: { realOnly: true, note: 'Runs for real. Five visitor threads share a room with 2 places. Each takes a place with sem_wait, stays 1 ms and gives it back with sem_post. A mutex protects the inside / max_inside counters. How many visitors were inside together depends on timing, so the program prints only what the semaphore guarantees: never more than 2, and both places free at the end.', code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <semaphore.h>
#include <stdio.h>
#include <unistd.h>

static sem_t places;                          // counts the free places in the room
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static int inside = 0, max_inside = 0;        // protected by lock

static void *visitor(void *arg) {
    (void)arg;
    sem_wait(&places);                        // take a place; sleeps while the count is 0
    pthread_mutex_lock(&lock);
    if (++inside > max_inside) max_inside = inside;
    pthread_mutex_unlock(&lock);
    usleep(1000);                             // stay inside for 1 ms
    pthread_mutex_lock(&lock);
    inside--;
    pthread_mutex_unlock(&lock);
    sem_post(&places);                        // give the place back, waking a sleeper
    return NULL;
}

int main(void) {
    sem_init(&places, 0, 2);                  // 0 = shared by threads only; 2 places
    pthread_t v[5];
    for (int i = 0; i < 5; i++) pthread_create(&v[i], NULL, visitor, NULL);
    for (int i = 0; i < 5; i++) pthread_join(v[i], NULL);
    int left;
    sem_getvalue(&places, &left);
    printf("5 visitors, 2 places, never more than 2 inside: %s\n", max_inside <= 2 ? "yes" : "no");
    printf("free places at the end: %d\n", left);
    sem_destroy(&places);
    return 0;
}
` },
    internals: [
      '**Count.** glibc keeps the semaphore\'s value in a word of the sem_t in user memory. sem_post, and a sem_wait that finds the value above 0, are atomic instructions only.',
      '**Sleep.** A sem_wait that finds 0 sleeps with the futex system call, and sem_post wakes it.',
      '**Errors.** Semaphores, unlike pthread functions, report errors the classic way: they return -1 and set errno. sem_wait can be interrupted by a signal handler and then fails with errno EINTR, so robust code calls it in a loop. `sem_trywait` returns -1 with EAGAIN instead of sleeping.',
      '**Named semaphores (optional).** `sem_init` makes an unnamed semaphore in memory you provide. A named semaphore, `sem_open("/name", O_CREAT, 0600, 1)`, lives in /dev/shm on Linux and can be opened by unrelated processes. A semaphore started at 1 can be used as a lock, but it has no owner, so nothing stops the wrong thread from posting it.',
    ],
    experiments: [
      'Example 1: started at 3, five threads call sem_wait and nobody posts. The first three take the value from 3 to 0 and go on; the other two sleep until someone calls sem_post.',
      'Example 2: `sem_init(&s, 0, 0); sem_post(&s); sem_wait(&s);` does not sleep. The post raised the value to 1 before anyone waited, and the wait takes it back to 0.',
      'Example 3: `sem_init(&places, 0, 1)` in the program turns the room into a single place. max_inside can only be 1, so the semaphore now works as a lock around the room.',
    ],
    debug: {
      brief: 'In the program, someone changes the setup line to `sem_init(&places, 0, 0);` "because the room starts empty". The program now prints nothing and never ends.',
      hint: 'What does the semaphore count: visitors inside, or free places?',
      rootCause: 'The value counts free places, not visitors. Started at 0, there are no free places: every visitor blocks in sem_wait, nobody ever reaches sem_post, and main waits forever in its first pthread_join.',
      fix: 'Start the semaphore at the number of places: `sem_init(&places, 0, 2);`.',
    },
    quiz: [
      { q: 'A semaphore is started at 3. Five threads call sem_wait and none has called sem_post. How many threads are sleeping?', options: ['2', '0', '3', '5'], answer: 0, explain: 'Three waits take the value from 3 down to 0; the other two sleep.' },
      { q: 'A semaphore is at 0. Thread A calls sem_post; later thread B calls sem_wait. What happens to B?', options: ['It returns at once: the post was remembered in the value', 'It sleeps until another post', 'It gets an error', 'It is undefined'], answer: 0, explain: 'The post raised the value to 1. A semaphore keeps posts in its count, even when nobody was waiting.' },
      { q: 'Which statement about a semaphore is true?', options: ['Any thread may call sem_post, not only one that called sem_wait', 'Only the thread that called sem_wait may call sem_post', 'Its value can go below zero', 'sem_post blocks when the value is high'], answer: 0, explain: 'A semaphore has no owner. That makes it good for signalling between threads, and weaker than a mutex as a lock.' },
      { q: 'In the program, what does sem_getvalue report after all five visitors have been joined?', options: ['2', '0', '5', 'It changes from run to run'], answer: 0, explain: 'Every visitor posted once for each wait, so the value is back at its starting value 2.' },
    ],
    practical: { task: 'Write the call that sets up an unnamed semaphore s, shared by the threads of one process, with the starting value 4.', accept: ['sem_init(&s, 0, 4);', 'sem_init(&s, 0, 4)', 'sem_init(&s,0,4);', 'sem_init(&s,0,4)'], hint: 'sem_init(address, shared-between-processes flag, value).', explain: 'sem_init(&s, 0, 4): pshared 0 means threads of this process only; 4 is the starting count.' },
  }),

  L({
    id: 'm9-sync.3', title: 'Condition variable',
    summary: 'A condition variable lets a thread sleep, without spinning, until another thread changes shared data and signals it.',
    prerequisites: ['m9-sync.2'],
    intro: [
      'Often a thread must wait until something is true: "an item is in the queue", "the result is ready". Checking in a loop wastes a core. A **condition variable** lets the thread sleep until another thread says the data has changed, like a doorbell. It is always used together with a mutex that protects that data. The condition being waited for, such as `ready == 1`, is the **predicate**.',
      'The waiting side follows a fixed pattern: lock the mutex, then `while (!ready) pthread_cond_wait(&cv, &m);`. **pthread_cond_wait** releases the mutex and goes to sleep in one atomic step, and locks the mutex again before it returns. The changing side locks the mutex, changes the data (`ready = 1`), wakes waiters and unlocks. **pthread_cond_signal / broadcast** wake one waiter or all of them: `pthread_cond_signal(&cv)` or `pthread_cond_broadcast(&cv)`.',
      '**The test must be a while, not an if.** POSIX allows a **spurious wake-up**, a return from pthread_cond_wait that nobody signalled, and another thread may change the data again before the woken thread gets the mutex back. A condition variable also has no memory: a signal sent while nobody waits is lost. The shared variable, read under the mutex, is the truth; the signal only says "look again".',
    ],
    terms: [
      { term: 'Condition variable', meaning: 'A queue of sleeping threads that wait for a condition on data protected by a mutex.' },
      { term: 'pthread_cond_wait', meaning: 'Atomically releases the mutex and sleeps; re-locks the mutex before returning.' },
      { term: 'pthread_cond_signal / broadcast', meaning: 'Wake one waiting thread / all waiting threads.' },
      { term: 'Spurious wake-up', meaning: 'Returning from cond_wait although nobody signalled; allowed by POSIX, so always re-check in a loop.' },
      { term: 'Predicate', meaning: 'The condition on shared data that the waiter is waiting for, such as ready == 1.' },
    ],
    lab: { id: 'm9-threads', props: { scenario: 'condvar', only: ['mutex', 'condvar'] }, caption: 'The consumer locks, finds ready == 0 and sleeps, releasing the mutex in the same step; the producer writes data, sets ready, signals and unlocks; the consumer re-locks and reads 42. Try the other order, where the producer runs first: the consumer finds ready == 1 and never waits.' },
    program: { realOnly: true, note: 'Runs for real. The consumer thread waits until ready is 1; main produces data = 42, sets ready and signals. Whether the consumer has to sleep depends on which thread runs first, but in both cases it reads 42: if it comes late, the while test finds ready already 1 and it does not wait at all.', code: String.raw`#include <pthread.h>
#include <stdio.h>

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t changed = PTHREAD_COND_INITIALIZER;
static int ready = 0, data = 0;               // both protected by lock

static void *consumer(void *arg) {
    int *got = arg;
    pthread_mutex_lock(&lock);
    while (!ready)                            // re-check after every wake-up
        pthread_cond_wait(&changed, &lock);   // unlock + sleep; re-lock before returning
    *got = data;
    pthread_mutex_unlock(&lock);
    return NULL;
}

int main(void) {
    int got = 0;
    pthread_t c;
    pthread_create(&c, NULL, consumer, &got);
    pthread_mutex_lock(&lock);
    data = 42;                                // produce the value...
    ready = 1;                                // ...then record that it is there
    pthread_cond_signal(&changed);            // wake the consumer if it is asleep
    pthread_mutex_unlock(&lock);
    pthread_join(c, NULL);
    printf("consumer got %d\n", got);
    return 0;
}
` },
    internals: [
      '**Release and sleep.** These must be one step. If pthread_cond_wait unlocked first and slept second, the producer could lock, set ready, signal and unlock in the gap. The signal would find nobody waiting and be lost, and the consumer would then sleep forever. Doing both atomically closes that gap.',
      '**Wake and re-check.** A woken thread returns from pthread_cond_wait holding the mutex again, but other threads may have run in between. With several consumers, one may take the only item before another wakes up. The while loop handles this and spurious wake-ups the same way: it simply checks again.',
      '**Bounded buffer (optional).** The classic use is a **bounded buffer**, a fixed-size queue between producer and consumer threads, with two condition variables, not_full and not_empty, and one mutex.',
      '**Implementation (optional).** glibc implements condition variables on top of futexes too. `pthread_cond_timedwait` adds a deadline and returns ETIMEDOUT when it passes.',
    ],
    experiments: [
      'Example 1: the consumer runs first. It locks, sees ready == 0 and calls pthread_cond_wait, which unlocks and sleeps. main locks, sets data and ready, signals and unlocks. The consumer wakes, re-locks, sees ready == 1, leaves the loop and reads 42.',
      'Example 2: main runs first and finishes the whole lock / set / signal / unlock before the consumer starts. The signal is lost because nobody waits, but that does not matter: the consumer\'s while test finds ready == 1, so it never calls pthread_cond_wait.',
      'Example 3: `pthread_cond_broadcast(&changed)` instead of signal wakes every waiting thread. With one consumer the output is the same. With several, each wakes, takes the mutex in turn and re-checks its condition.',
    ],
    debug: {
      brief: 'A queue has one producer and two consumer threads. Each consumer runs `pthread_mutex_lock(&m); if (count == 0) pthread_cond_wait(&not_empty, &m); item = buf[--count]; pthread_mutex_unlock(&m);`. Usually it works, but now and then a consumer takes an item from an empty queue: count goes to -1 and it reads outside the buffer.',
      hint: 'After pthread_cond_wait returns, is count still above 0? Who else could have run?',
      rootCause: 'pthread_cond_wait returning only means "something may have changed". Between the producer\'s signal and the moment the woken consumer re-locks the mutex, the other consumer can take the item. A spurious wake-up has the same effect. With if, the woken consumer does not re-check and takes an item that is not there.',
      fix: 'Wait in a loop: `while (count == 0) pthread_cond_wait(&not_empty, &m);`.',
    },
    quiz: [
      { q: 'Why must the waiter write `while (!ready)` rather than `if (!ready)` around pthread_cond_wait?', options: ['Spurious wake-ups are allowed, and another thread may change the data before the waiter re-locks the mutex', 'while is faster than if', 'if does not compile with pthread_cond_wait', 'To release the mutex twice'], answer: 0, explain: 'Returning from cond_wait only means "maybe something changed". The condition must be re-checked with the mutex held.' },
      { q: 'A thread calls pthread_cond_signal when no thread is waiting on that condition variable. What happens?', options: ['The signal is lost', 'The next waiter returns immediately', 'The call blocks until someone waits', 'It is an error'], answer: 0, explain: 'Condition variables have no memory. That is why the waiter checks a shared variable under the mutex instead of relying on the signal.' },
      { q: 'What does pthread_cond_wait do with the mutex?', options: ['Releases it while sleeping and locks it again before returning', 'Nothing', 'Destroys it', 'Locks it a second time'], answer: 0, explain: 'It unlocks atomically with going to sleep, so the signalling thread can take the mutex, and re-locks it before the waiter continues.' },
      { q: 'Which call wakes every thread waiting on a condition variable?', options: ['pthread_cond_broadcast', 'pthread_cond_signal', 'pthread_mutex_unlock', 'sem_post'], answer: 0, explain: 'signal wakes one waiter, broadcast wakes all of them.' },
    ],
    practical: { task: 'In the program, change data = 42; to data = 7; and run. What does it print?', accept: ['consumer got 7', '7'], hint: 'The consumer copies data once ready is 1.', explain: 'The consumer reads data under the mutex after it sees ready == 1, so it gets 7, whichever thread ran first.' },
  }),
];
