import { Lesson } from '../../lib/lesson-types';

const L = (l: Omit<Lesson, 'module' | 'status' | 'level'> & { level?: Lesson['level'] }): Lesson =>
  ({ level: 'intermediate', ...l, module: 9, status: 'ready' });

// m9-pthreads split into 2 parts: create a thread, join a thread. Both programs run for real (threads);
// they print only after pthread_join, so their output never depends on which thread ran first.
export const parts: Lesson[] = [
  L({
    id: 'm9-pthreads.1', title: 'Create a thread',
    summary: 'pthread_create starts a second flow of execution inside the same process. It runs a function you choose with one void * argument.',
    prerequisites: ['m9-fork', 'm3-struct'],
    intro: [
      'A **thread** is one flow of execution: its own registers (including the instruction pointer) and its own **stack** for local variables. A process starts with one thread, the one running `main`. fork() makes a second process with a copy of the memory. A new thread instead lives in the **same** process, like a second cook in the same kitchen: it sees the same global variables, the same heap and the same open files. The kernel gives each thread its own ID, the **TID**.',
      '**pthread_create**, called as `pthread_create(&t, NULL, fn, arg)`, starts a new thread that runs `fn(arg)` and stores a handle for it in `t`, of type **pthread_t**. The second argument chooses attributes; NULL means the defaults. The **thread function** always has the type `void *fn(void *)`. It receives one pointer, usually to a struct holding its input and a place for its answer, and returns a pointer.',
      '**pthread functions do not set errno**: they return 0 on success or an error number directly, such as `EAGAIN` when no more threads can be made. In the program, main waits for the thread with `pthread_join(t, NULL)` before it reads the answer. That call is the subject of the next part.',
    ],
    terms: [
      { term: 'Thread', meaning: 'An independent flow of execution inside a process, with its own registers and stack, sharing memory and open files with the other threads.' },
      { term: 'pthread_create', meaning: 'Starts a new thread running fn(arg). Returns 0 or an error number.' },
      { term: 'pthread_t', meaning: 'The handle the pthread functions use to name a thread.' },
      { term: 'Thread function', meaning: 'The function a new thread runs: void *fn(void *arg).' },
      { term: 'TID', meaning: 'The kernel\'s ID of one thread (gettid()). The first thread\'s TID equals the PID.' },
    ],
    program: { realOnly: true, note: 'Runs for real. worker runs in a second thread and writes its answer into the struct main passed in. main reads the struct only after pthread_join, so the output is the same every run. The last two lines show that both threads belong to one process: the first thread\'s TID is the PID, the new one has a TID of its own.', code: String.raw`#define _GNU_SOURCE
#include <pthread.h>
#include <stdio.h>
#include <unistd.h>

struct job { int n; long square; int tid_is_pid; };  // what the thread gets and fills in

static void *worker(void *arg) {         // a thread function: takes a void *, returns a void *
    struct job *j = arg;                  // the pointer that was given to pthread_create
    j->square = (long)j->n * j->n;
    j->tid_is_pid = gettid() == getpid(); // is this thread the process's first thread?
    return NULL;
}

int main(void) {
    struct job j = { .n = 12 };
    pthread_t t;
    int err = pthread_create(&t, NULL, worker, &j);   // run worker(&j) in a new thread
    if (err != 0) { printf("pthread_create failed: %d\n", err); return 1; }
    pthread_join(t, NULL);                // wait for the thread to finish (next part)
    printf("thread computed %d * %d = %ld\n", j.n, j.n, j.square);
    printf("main's TID equals the PID: %s\n", gettid() == getpid() ? "yes" : "no");
    printf("new thread's TID equals the PID: %s\n", j.tid_is_pid ? "yes" : "no");
    return 0;
}
` },
    internals: [
      '**Clone.** On Linux a thread is a kernel **task** that shares its address space with other tasks. glibc\'s pthread_create calls the clone3 (or clone) system call with flags such as `CLONE_VM` (same memory), `CLONE_FILES` (same file descriptor table), `CLONE_SIGHAND` (same signal handlers) and `CLONE_THREAD` (same thread group, so getpid() returns the same PID).',
      '**Schedule.** Each task has its own TID and is scheduled on its own, so two threads can run on two cores at the same moment.',
      '**Stack.** Each thread needs its own user stack. glibc allocates it with mmap; on x86-64 Linux its default size follows the stack size limit (`ulimit -s`, commonly 8 MiB). worker\'s local variables live on that stack and are private to it, unless a pointer to them is handed to another thread.',
      '**Link (optional).** Since glibc 2.34 the pthread functions are part of libc itself, so the program links without `-pthread` or `-lpthread` (both still work and are harmless). On older systems compile threaded code with `gcc -pthread`. gettid() has a glibc wrapper since glibc 2.30; it needs `_GNU_SOURCE`.',
    ],
    experiments: [
      'Example 1: `struct job j = { .n = 5 };` passed as `&j` gives the thread a pointer to main\'s struct. When the thread writes `j->square = 25`, main sees 25 in `j.square` after the join. There is only one struct, in memory both threads share.',
      'Example 2: `pthread_create(&t, NULL, worker, NULL);` passes NULL as the argument, so worker receives `arg == NULL`. A thread that needs no input can ignore it with `(void)arg;`, as many programs do.',
      'Example 3: `int err = pthread_create(...);` followed by `if (err != 0)` is the right check. Testing `== -1` and printing errno would be wrong: pthread functions return the error number itself (for example EAGAIN) and leave errno alone.',
      'Run the program under `strace -f ./a.out`. The new thread appears as a clone3(...) call whose flags include CLONE_VM and CLONE_THREAD.',
    ],
    debug: {
      brief: 'A program starts three threads with `for (int i = 0; i < 3; i++) pthread_create(&t[i], NULL, worker, &i);` and each worker records `*(int *)arg` as its id. The ids should be 0, 1 and 2, once each. Run six times here (gcc 13.3, x86-64 Ubuntu), no run recorded id 0, several recorded the same id twice, and most recorded id 3, a value the loop body never sees. Why?',
      hint: 'How many variables called i exist, and when does each thread read it?',
      rootCause: 'All three threads get a pointer to the same variable i. They read it some time after pthread_create returns, while the loop is already changing it, so several threads can see the same value and some values are never seen. A thread that reads after the loop has ended even reads a variable whose lifetime is over, which is undefined behaviour.',
      fix: 'Give each thread its own argument object that outlives it: `int ids[3]; ids[i] = i; pthread_create(&t[i], NULL, worker, &ids[i]);`, or one struct per thread as in the program.',
    },
    quiz: [
      { q: 'Which of these is NOT shared by two threads of the same process?', options: ['Their stacks (each thread has its own)', 'Global variables', 'Open file descriptors', 'The PID'], answer: 0, explain: 'Each thread has its own stack and registers. Globals, the heap, open files and the PID belong to the process and are shared.' },
      { q: 'pthread_create fails because a resource limit was reached. How does it report the error?', options: ['It returns an error number such as EAGAIN', 'It returns -1 and sets errno', 'It returns NULL', 'It raises SIGSEGV'], answer: 0, explain: 'pthread functions return 0 or an error number directly; they do not set errno.' },
      { q: 'What type must a thread function have?', options: ['void *fn(void *)', 'int fn(void)', 'void fn(int)', 'int main(void)'], answer: 0, explain: 'It receives one void * (the arg of pthread_create) and returns a void *.' },
      { q: 'In the program, what does the new thread\'s gettid() == getpid() give, on Linux?', options: ['false: the new thread has its own TID, and the PID is the first thread\'s TID', 'true: every thread\'s TID is the PID', 'It does not compile: gettid works only in main', 'It differs from run to run'], answer: 0, explain: 'All threads share one PID (CLONE_THREAD), which equals the TID of the first thread. Every later thread gets a new TID.' },
    ],
    practical: { task: 'Change .n = 12 to .n = 9 in the program. What does the first line print?', accept: ['thread computed 9 * 9 = 81', 'thread computed 9*9 = 81', '81'], hint: 'The thread squares j->n.', explain: 'The thread computes 9 * 9 = 81 into j.square, and main prints it after the join.' },
  }),

  L({
    id: 'm9-pthreads.2', title: 'Join a thread',
    summary: 'pthread_join waits until a thread has finished and collects its return value. main must join before it uses the results or returns.',
    prerequisites: ['m9-pthreads.1'],
    intro: [
      '**pthread_join**, called as `pthread_join(t, &ret)`, puts the calling thread to sleep until thread t has finished. It then stores the **return value of a thread**, the pointer t\'s function returned, into `ret`. Pass NULL instead of `&ret` if you do not need it. It is the thread version of waitpid(): **one join per thread, and after the join everything the thread wrote is safe to read**.',
      'Threads run in no fixed order: the second thread created may finish first. A program that prints from several threads can print in a different order on every run. The reliable pattern is the one in the program: each thread writes its result into its own struct, and main joins the threads one by one and prints in the order it chooses.',
      'Returning from main, or calling exit(), ends the **whole process**, including every thread still running. So main must join its threads before it returns. A thread can end itself by returning from its function or by calling **pthread_exit**(value); either way, value is what pthread_join hands back. A **detached thread** is the exception: nobody joins it, and its resources are freed automatically when it ends.',
    ],
    terms: [
      { term: 'pthread_join', meaning: 'Waits for a thread to finish and receives its return value.' },
      { term: 'Return value of a thread', meaning: 'The void * its function returns (or passes to pthread_exit); pthread_join stores it.' },
      { term: 'pthread_exit', meaning: 'Ends the calling thread only; in main it lets the other threads keep running.' },
      { term: 'Detached thread', meaning: 'A thread nobody will join (pthread_detach); its resources are freed automatically when it ends.' },
    ],
    program: { realOnly: true, note: 'Runs for real. Three threads each add up one slice of 1..120. They may finish in any order, but main joins thread 0, then 1, then 2, and prints after each join, so the lines always come out in the same order. The pointer each thread returns comes back through ret.', code: String.raw`#include <pthread.h>
#include <stdio.h>

#define N 120
#define THREADS 3

struct job { int from, to; long sum; };   // a slice [from, to) and its result

static void *worker(void *arg) {
    struct job *j = arg;
    for (int i = j->from; i < j->to; i++)
        j->sum += i + 1;                  // adds the numbers from+1 .. to
    return j;                             // handed to whoever joins this thread
}

int main(void) {
    pthread_t tid[THREADS];
    struct job jobs[THREADS];
    for (int t = 0; t < THREADS; t++) {
        jobs[t] = (struct job){ t * N / THREADS, (t + 1) * N / THREADS, 0 };
        pthread_create(&tid[t], NULL, worker, &jobs[t]);
    }
    long total = 0;
    for (int t = 0; t < THREADS; t++) {
        void *ret;
        pthread_join(tid[t], &ret);       // sleeps until thread t has returned
        struct job *j = ret;
        printf("thread %d added %d..%d: %ld\n", t, j->from + 1, j->to, j->sum);
        total += j->sum;
    }
    printf("total = %ld (expected %d)\n", total, N * (N + 1) / 2);
    return 0;
}
` },
    internals: [
      '**Finish.** When a thread ends, glibc\'s start code stores its return value. The kernel clears a word in the thread\'s descriptor and wakes anyone waiting on it with a futex.',
      '**Wait.** pthread_join sleeps on that word. Run the program under gdb and interrupt a join: the main thread is inside `__pthread_clockjoin_ex`.',
      '**Synchronize.** pthread_join also **synchronizes**: everything the thread wrote before it ended is visible to the joining thread afterwards. That is why main may read `j->sum` without any lock once the join has returned, but must not read it before.',
      '**Leftovers.** A thread that has ended but was never joined, and was not detached, keeps its stack and descriptor until the process ends, much like a zombie process. Joining the same thread twice, or joining a detached thread, is undefined behaviour. A thread that calls pthread_join on itself gets the error EDEADLK.',
    ],
    experiments: [
      'Example 1: with `#define THREADS 4` (N stays 120) the slices are 1..30, 31..60, 61..90 and 91..120. The total is still 7260: the slices cover every number exactly once.',
      'Example 2: `pthread_join(tid[t], NULL);` waits just the same but throws the return value away. The program could then read `jobs[t].sum` directly, because the thread wrote into that struct.',
      'Example 3: a worker that ends with `pthread_exit(j);` instead of `return j;` gives the same output. pthread_join receives j either way.',
    ],
    debug: {
      brief: 'A worker sleeps 200 ms and then prints "worker: report saved". main calls `pthread_create(&t, NULL, save_report, NULL);`, prints "main: worker started" and ends with `return 0;`. Run here (gcc 13.3, x86-64 Ubuntu), only "main: worker started" appears, and the exit status is 0. Why?',
      hint: 'What does returning from main do to the other threads of the process?',
      rootCause: 'Returning from main calls exit(), which ends the whole process, including the worker thread that is still sleeping. The worker never reaches its printf. Nothing reports an error: the threads just disappear.',
      fix: 'Call `pthread_join(t, NULL);` before `return 0;`. (Ending main with `pthread_exit(NULL)` would also let the worker finish, because the process then lives until its last thread ends.)',
    },
    quiz: [
      { q: 'main creates a thread and then calls exit(0) at once. What happens to the thread?', options: ['It is ended together with the process', 'It keeps running on its own', 'It becomes a zombie process', 'It becomes a new process'], answer: 0, explain: 'exit ends the process, and every thread in it.' },
      { q: 'Three threads each print one line as soon as they finish their work. Which statement is true?', options: ['The order of the lines can change from run to run', 'The lines always appear in creation order', 'The lines always appear in reverse order', 'The program does not compile'], answer: 0, explain: 'The scheduler decides when each thread runs. Collect results and print them from main after joining for a fixed order.' },
      { q: 'What does the second argument of pthread_join(t, &ret) receive?', options: ['The void * that thread t returned', 'The exit status of the process', 'The thread\'s TID', 'The thread\'s argument'], answer: 0, explain: 'ret receives the pointer the thread function returned or passed to pthread_exit.' },
      { q: 'In the program, what is printed on the line for thread 1?', options: ['thread 1 added 41..80: 2420', 'thread 1 added 1..40: 820', 'thread 1 added 41..80: 2460', 'It changes from run to run'], answer: 0, explain: 'Thread 1 gets from = 40, to = 80 and adds 41 + ... + 80 = 2420. main prints after joining it, so the line never changes.' },
    ],
    practical: { task: 'Change N to 60 (keep THREADS 3) and run. What does the last line print?', accept: ['total = 1830 (expected 1830)', 'total = 1830', '1830'], hint: '1 + 2 + ... + 60 = 60 * 61 / 2.', explain: 'The three slices are 1..20, 21..40 and 41..60; together they add to 1830, which matches 60 * 61 / 2.' },
  }),
];
